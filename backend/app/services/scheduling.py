from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
import json
import sqlite3
from uuid import uuid4

from app.schemas.plans import ScheduleUpdate
from app.services.plan_generation import InsufficientStudyTimeError, get_training_plan
from app.services.prerequisites import topological_sort


class TrainingPlanNotFoundError(LookupError):
    pass


def adapt_training_schedule(
    connection: sqlite3.Connection,
    plan_id: str,
    payload: ScheduleUpdate,
) -> tuple[dict[str, object], str]:
    plan = connection.execute(
        "SELECT * FROM training_plans WHERE id = ?", (plan_id,)
    ).fetchone()
    if plan is None:
        raise TrainingPlanNotFoundError(plan_id)

    hours_per_day = (
        float(payload.available_hours_per_day)
        if payload.available_hours_per_day is not None
        else float(payload.hours_per_week) / 7
    )
    hours_per_week = (
        float(payload.hours_per_week)
        if payload.hours_per_week is not None
        else hours_per_day * 7
    )

    today = date.today()
    progress_rows = connection.execute(
        """
        SELECT progress_entries.plan_item_id,
               progress_entries.status,
               progress_entries.hours_completed
        FROM progress_entries
        JOIN plan_items ON plan_items.id = progress_entries.plan_item_id
        WHERE plan_items.plan_id = ?
          AND progress_entries.id = (
              SELECT latest.id
              FROM progress_entries AS latest
              WHERE latest.plan_item_id = progress_entries.plan_item_id
              ORDER BY latest.updated_at DESC, latest.rowid DESC
              LIMIT 1
          )
        """,
        (plan_id,),
    ).fetchall()
    progress_by_item = {
        row["plan_item_id"]: {
            "is_completed": row["status"] == "completed",
            "hours_completed": float(row["hours_completed"] or 0),
        }
        for row in progress_rows
    }

    item_rows = connection.execute(
        """
        SELECT pi.id, pi.topic_id, pi.order_index, pi.estimated_hours,
               pi.priority_score, t.name AS topic_name,
               t.is_foundational, t.is_production_critical
        FROM plan_items AS pi
        LEFT JOIN topics AS t ON t.id = pi.topic_id
        WHERE pi.plan_id = ?
        ORDER BY pi.order_index
        """,
        (plan_id,),
    ).fetchall()
    item_by_id = {row["id"]: row for row in item_rows}
    completed_ids = {
        item_id
        for item_id, progress in progress_by_item.items()
        if progress["is_completed"] and item_id in item_by_id
    }
    incomplete_ids = set(item_by_id).difference(completed_ids)
    remaining_hours_by_item = {
        item_id: max(
            0.0,
            float(item_by_id[item_id]["estimated_hours"])
            - progress_by_item.get(item_id, {}).get("hours_completed", 0.0),
        )
        for item_id in incomplete_ids
    }

    item_dependencies = connection.execute(
        """
        SELECT pip.plan_item_id, pip.prerequisite_item_id
        FROM plan_item_prerequisites AS pip
        JOIN plan_items AS dependent ON dependent.id = pip.plan_item_id
        WHERE dependent.plan_id = ?
        """,
        (plan_id,),
    ).fetchall()
    item_edges = [
        (row["plan_item_id"], row["prerequisite_item_id"])
        for row in item_dependencies
        if row["plan_item_id"] in incomplete_ids
        and row["prerequisite_item_id"] in incomplete_ids
    ]
    ordered_incomplete_ids = topological_sort(
        list(incomplete_ids),
        item_edges,
        {
            item_id: -float(item_by_id[item_id]["order_index"])
            for item_id in incomplete_ids
        },
    )

    topic_rows = connection.execute(
        "SELECT id, is_foundational, is_production_critical FROM topics"
    ).fetchall()
    required_topic_ids = {
        row["id"]
        for row in topic_rows
        if row["is_foundational"] or row["is_production_critical"]
    }
    topic_edges = connection.execute(
        "SELECT topic_id, prerequisite_topic_id FROM topic_prerequisites"
    ).fetchall()
    topic_prerequisites: dict[str, set[str]] = {
        row["id"]: set() for row in topic_rows
    }
    for edge in topic_edges:
        topic_prerequisites.setdefault(edge["topic_id"], set()).add(
            edge["prerequisite_topic_id"]
        )
    pending = list(required_topic_ids)
    while pending:
        current = pending.pop()
        for prerequisite in topic_prerequisites.get(current, set()):
            if prerequisite not in required_topic_ids:
                required_topic_ids.add(prerequisite)
                pending.append(prerequisite)

    groups: dict[str, list[str]] = {}
    group_topic_ids: dict[str, str | None] = {}
    for item_id in ordered_incomplete_ids:
        topic_id = item_by_id[item_id]["topic_id"]
        group_key = topic_id if topic_id is not None else f"item:{item_id}"
        groups.setdefault(group_key, []).append(item_id)
        group_topic_ids[group_key] = topic_id

    ordered_groups = sorted(
        groups,
        key=lambda group: min(
            int(item_by_id[item_id]["order_index"]) for item_id in groups[group]
        ),
    )
    required_groups = {
        group
        for group in ordered_groups
        if group_topic_ids[group] in required_topic_ids
    }
    required_hours = sum(
        remaining_hours_by_item[item_id]
        for group in required_groups
        for item_id in groups[group]
    )

    start_date = max(today, date.fromisoformat(plan["start_date"] or today.isoformat()))
    end_date = date.fromisoformat(plan["end_date"] or start_date.isoformat())
    available_days = max(0, (end_date - start_date).days + 1)
    daily_capacities = [hours_per_day] * available_days
    if available_days and completed_ids:
        completed_sessions = connection.execute(
            """
            SELECT scheduled_date, SUM(scheduled_hours) AS scheduled_hours
            FROM plan_item_sessions
            WHERE plan_item_id IN ({})
            GROUP BY scheduled_date
            """.format(",".join("?" for _ in completed_ids)),
            tuple(completed_ids),
        ).fetchall()
        for session in completed_sessions:
            session_date = date.fromisoformat(session["scheduled_date"])
            day_index = (session_date - start_date).days
            if 0 <= day_index < available_days:
                daily_capacities[day_index] = max(
                    0.0,
                    daily_capacities[day_index] - float(session["scheduled_hours"]),
                )
    remaining_capacity = sum(daily_capacities)
    if required_hours > remaining_capacity + 0.0001:
        raise InsufficientStudyTimeError(
            f"Remaining foundational and production-critical activities need "
            f"{required_hours:.2f} hours, but {remaining_capacity:.2f} hours remain "
            "before the target date. Increase daily study time or extend the plan."
        )

    selected_groups = set(required_groups)
    deferred_groups: set[str] = set()
    capacity_left = remaining_capacity - required_hours
    groups_by_topic = {
        topic_id: group
        for group, topic_id in group_topic_ids.items()
        if topic_id is not None
    }
    for group in ordered_groups:
        if group in selected_groups:
            continue
        topic_id = group_topic_ids[group]
        if topic_id is not None and any(
            prerequisite in groups_by_topic
            and groups_by_topic[prerequisite] not in selected_groups
            for prerequisite in topic_prerequisites.get(topic_id, set())
        ):
            deferred_groups.add(group)
            continue

        group_hours = sum(
            remaining_hours_by_item[item_id]
            for item_id in groups[group]
        )
        if group_hours <= capacity_left + 0.0001:
            selected_groups.add(group)
            capacity_left = max(0.0, capacity_left - group_hours)
        else:
            deferred_groups.add(group)

    selected_item_ids = [
        item_id
        for item_id in ordered_incomplete_ids
        if (
            item_by_id[item_id]["topic_id"]
            if item_by_id[item_id]["topic_id"] is not None
            else f"item:{item_id}"
        )
        in selected_groups
    ]
    new_sessions = _pack_remaining_activities(
        selected_item_ids,
        remaining_hours_by_item,
        daily_capacities,
        start_date,
    )

    deferred_topic_names = sorted(
        {
            item_by_id[item_id]["topic_name"]
            for group in deferred_groups
            for item_id in groups[group]
            if item_by_id[item_id]["topic_name"]
        }
    )
    now = datetime.now(timezone.utc).isoformat()
    with connection:
        if incomplete_ids:
            placeholders = ",".join("?" for _ in incomplete_ids)
            connection.execute(
                f"DELETE FROM plan_item_sessions WHERE plan_item_id IN ({placeholders})",
                tuple(incomplete_ids),
            )
        connection.executemany(
            """
            INSERT INTO plan_item_sessions
                (id, plan_item_id, session_index, scheduled_date, scheduled_hours)
            VALUES (?, ?, ?, ?, ?)
            """,
            [
                (str(uuid4()), item_id, index, session_date, scheduled_hours)
                for item_id, index, session_date, scheduled_hours in new_sessions
            ],
        )
        connection.execute(
            """
            UPDATE training_plans
            SET hours_per_week = ?, available_hours_per_day = ?,
                deferred_topics_json = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                hours_per_week,
                hours_per_day,
                json.dumps(deferred_topic_names),
                now,
                plan_id,
            ),
        )

    updated_plan = get_training_plan(connection, plan_id)
    if updated_plan is None:
        raise RuntimeError("The adapted training plan could not be retrieved.")
    if deferred_topic_names:
        message = (
            f"Schedule adapted. {len(deferred_topic_names)} lower-priority topic(s) "
            "were deferred because of the remaining time."
        )
    else:
        message = "Schedule adapted to the updated daily study availability."
    return updated_plan, message


def _pack_remaining_activities(
    item_ids: list[str],
    remaining_hours_by_item: dict[str, float],
    daily_capacities: list[float],
    schedule_start_date: date,
) -> list[tuple[str, int, str, float]]:
    sessions: list[tuple[str, int, str, float]] = []
    current_day = 0
    hours_used_today = 0.0
    sessions_by_item: dict[str, int] = defaultdict(int)
    epsilon = 0.0001
    for item_id in item_ids:
        remaining = round(remaining_hours_by_item[item_id], 4)
        while remaining > epsilon:
            if current_day >= len(daily_capacities):
                raise InsufficientStudyTimeError(
                    "Remaining activities do not fit before the target date."
                )
            available_today = round(
                daily_capacities[current_day] - hours_used_today, 4
            )
            if available_today <= epsilon:
                current_day += 1
                hours_used_today = 0.0
                continue
            session_hours = round(min(remaining, available_today), 4)
            sessions.append(
                (
                    item_id,
                    sessions_by_item[item_id],
                    (schedule_start_date + timedelta(days=current_day)).isoformat(),
                    session_hours,
                )
            )
            sessions_by_item[item_id] += 1
            remaining = round(remaining - session_hours, 4)
            hours_used_today = round(hours_used_today + session_hours, 4)
    return sessions
