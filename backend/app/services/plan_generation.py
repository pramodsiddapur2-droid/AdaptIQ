from dataclasses import dataclass
from datetime import date, timedelta
import json
import re
import sqlite3
from uuid import uuid4

from app.schemas.plans import TrainingPlanCreate
from app.services.prerequisites import (
    PrerequisiteCycleError,
    detect_topic_prerequisites,
    topological_sort,
)
from app.services.topic_analysis import TOPIC_RULES, normalize_topic_name


class PlanGenerationError(ValueError):
    pass


class InsufficientStudyTimeError(PlanGenerationError):
    pass


@dataclass(frozen=True)
class PlannedActivity:
    id: str
    topic_id: str
    title: str
    activity_type: str
    order_index: int
    estimated_hours: float
    learning_objective: str
    practice_activity: str
    revision_activity: str
    priority_score: float
    priority_rationale: str
    prerequisite_item_ids: tuple[str, ...]


def _topic_priority(
    topic: sqlite3.Row, skill_level: str, dependant_count: int
) -> tuple[float, str]:
    score = float(topic["importance_score"])
    reasons = [f"base importance {score:.3f}"]

    if topic["is_foundational"]:
        adjustment = {"beginner": 0.10, "intermediate": 0.05, "advanced": 0.0}[
            skill_level
        ]
        score += adjustment
        if adjustment:
            reasons.append(f"foundational +{adjustment:.2f} for {skill_level}")

    if topic["is_production_critical"]:
        score += 0.10
        reasons.append("production relevance +0.10")

    difficulty_adjustments = {
        "beginner": {"beginner": 0.08, "intermediate": 0.0, "advanced": -0.12},
        "intermediate": {"beginner": 0.02, "intermediate": 0.08, "advanced": 0.0},
        "advanced": {"beginner": -0.03, "intermediate": 0.04, "advanced": 0.10},
    }
    difficulty_adjustment = difficulty_adjustments[skill_level][
        topic["difficulty_level"]
    ]
    score += difficulty_adjustment
    if difficulty_adjustment:
        reasons.append(
            f"difficulty fit {topic['difficulty_level']} {difficulty_adjustment:+.2f}"
        )

    dependency_adjustment = min(0.10, dependant_count * 0.025)
    score += dependency_adjustment
    if dependency_adjustment:
        reasons.append(
            f"prerequisite value +{dependency_adjustment:.2f} "
            f"({dependant_count} dependent topic(s))"
        )

    final_score = round(min(1.0, max(0.0, score)), 3)
    rationale = "; ".join(reasons) + f"; capped priority score {final_score:.3f}."
    return final_score, rationale


def _goal_tokens(value: str) -> set[str]:
    ignored = {
        "about",
        "and",
        "be",
        "build",
        "by",
        "create",
        "for",
        "from",
        "in",
        "learn",
        "learning",
        "me",
        "my",
        "of",
        "on",
        "the",
        "to",
        "understand",
        "with",
    }
    tokens = {
        token
        for token in re.findall(r"[a-z0-9+#.]+", value.casefold())
        if len(token) > 2 and token not in ignored
    }
    return {token[:-1] if token.endswith("s") and len(token) > 4 else token for token in tokens}


def _goal_matches(
    topic: sqlite3.Row, goal_tokens: set[str]
) -> bool:
    names = [topic["name"]]
    for rule in TOPIC_RULES:
        if normalize_topic_name(rule.name) == normalize_topic_name(topic["name"]):
            names.extend(rule.aliases)
            break
    topic_tokens: set[str] = set()
    for name in names:
        topic_tokens.update(_goal_tokens(name))
    return bool(goal_tokens.intersection(topic_tokens))


def _is_known(topic: sqlite3.Row, known_terms: set[str]) -> bool:
    topic_name = normalize_topic_name(topic["name"])
    if topic_name in known_terms:
        return True
    for rule in TOPIC_RULES:
        if normalize_topic_name(rule.name) == topic_name:
            return any(normalize_topic_name(alias) in known_terms for alias in rule.aliases)
    return False


def _prerequisite_closure(
    roots: set[str], prerequisites: dict[str, set[str]]
) -> set[str]:
    closure: set[str] = set()
    pending = list(roots)
    while pending:
        current = pending.pop()
        if current in closure:
            continue
        closure.add(current)
        pending.extend(prerequisites.get(current, set()) - closure)
    return closure


def _estimated_topic_hours(topic: sqlite3.Row, skill_level: str) -> float:
    base_hours = {"beginner": 2.0, "intermediate": 3.5, "advanced": 5.0}[
        topic["difficulty_level"]
    ]
    skill_factor = {"beginner": 1.25, "intermediate": 1.0, "advanced": 0.8}[
        skill_level
    ]
    return round(max(0.75, base_hours * skill_factor), 2)


def _build_activities(
    ordered_topics: list[sqlite3.Row],
    selected_ids: set[str],
    topic_priorities: dict[str, tuple[float, str]],
    prerequisites: dict[str, set[str]],
    known_ids: set[str],
    learner_goal: str,
    skill_level: str,
) -> list[PlannedActivity]:
    last_activity_by_topic: dict[str, str] = {}
    activities: list[PlannedActivity] = []

    for topic in ordered_topics:
        topic_id = topic["id"]
        if topic_id not in selected_ids:
            continue

        total_hours = _estimated_topic_hours(topic, skill_level)
        activity_hours = (
            round(total_hours * 0.60, 2),
            round(total_hours * 0.25, 2),
            round(total_hours - round(total_hours * 0.60, 2) - round(total_hours * 0.25, 2), 2),
        )
        priority_score, priority_rationale = topic_priorities[topic_id]
        objective = (
            f"Explain and apply {topic['name']}: "
            f"{topic['description'] or 'the core concepts and their use'}."
        )
        practice = (
            f"Complete a small practical exercise applying {topic['name']} "
            f"to the goal: {learner_goal}."
        )
        revision = (
            f"Recall the key ideas in {topic['name']} and review one concept "
            "that was difficult."
        )

        prerequisite_items = tuple(
            last_activity_by_topic[prerequisite_id]
            for prerequisite_id in sorted(prerequisites.get(topic_id, set()))
            if prerequisite_id in selected_ids
            and prerequisite_id not in known_ids
            and prerequisite_id in last_activity_by_topic
        )
        learning_id = str(uuid4())
        practice_id = str(uuid4())
        revision_id = str(uuid4())
        definitions = (
            (
                learning_id,
                "learning",
                f"Learn: {topic['name']}",
                activity_hours[0],
                objective,
                "",
                "",
                prerequisite_items,
            ),
            (
                practice_id,
                "practice",
                f"Practice: {topic['name']}",
                activity_hours[1],
                objective,
                practice,
                "",
                (learning_id,),
            ),
            (
                revision_id,
                "revision",
                f"Revise: {topic['name']}",
                activity_hours[2],
                objective,
                "",
                revision,
                (practice_id,),
            ),
        )
        for (
            item_id,
            activity_type,
            title,
            estimated_hours,
            learning_objective,
            practice_activity,
            revision_activity,
            required_items,
        ) in definitions:
            activities.append(
                PlannedActivity(
                    id=item_id,
                    topic_id=topic_id,
                    title=title,
                    activity_type=activity_type,
                    order_index=len(activities),
                    estimated_hours=estimated_hours,
                    learning_objective=learning_objective,
                    practice_activity=practice_activity,
                    revision_activity=revision_activity,
                    priority_score=priority_score,
                    priority_rationale=priority_rationale,
                    prerequisite_item_ids=required_items,
                )
            )
        last_activity_by_topic[topic_id] = revision_id

    return activities


def _schedule_activities(
    activities: list[PlannedActivity],
    start_date: date,
    target_duration_days: int,
    hours_per_day: float,
) -> list[tuple[str, int, str, float]]:
    sessions: list[tuple[str, int, str, float]] = []
    current_day = 0
    hours_used_today = 0.0
    sessions_by_item: dict[str, int] = {}
    epsilon = 0.0001

    for activity in activities:
        remaining = activity.estimated_hours
        while remaining > epsilon:
            if current_day >= target_duration_days:
                raise InsufficientStudyTimeError(
                    "The selected activities exceed the requested study duration."
                )
            available_today = round(hours_per_day - hours_used_today, 4)
            if available_today <= epsilon:
                current_day += 1
                hours_used_today = 0.0
                continue
            scheduled_hours = round(min(remaining, available_today), 4)
            if scheduled_hours <= 0:
                raise InsufficientStudyTimeError(
                    "Available daily study time is too small to schedule activities."
                )
            session_index = sessions_by_item.get(activity.id, 0)
            sessions.append(
                (
                    activity.id,
                    session_index,
                    (start_date + timedelta(days=current_day)).isoformat(),
                    scheduled_hours,
                )
            )
            sessions_by_item[activity.id] = session_index + 1
            remaining = round(remaining - scheduled_hours, 4)
            hours_used_today = round(hours_used_today + scheduled_hours, 4)

    return sessions


def _resolve_plan_dates(payload: TrainingPlanCreate) -> tuple[date, date, int]:
    start_date = payload.start_date or date.today()
    if payload.target_duration_days is not None:
        duration_days = payload.target_duration_days
    elif payload.end_date is not None:
        duration_days = (payload.end_date - start_date).days + 1
    else:
        duration_days = 28
    if duration_days < 1:
        raise PlanGenerationError("The target duration must include at least one day.")
    end_date = payload.end_date or (start_date + timedelta(days=duration_days - 1))
    if (end_date - start_date).days + 1 != duration_days:
        raise PlanGenerationError("The plan dates do not match the target duration.")
    return start_date, end_date, duration_days


def generate_training_plan(
    connection: sqlite3.Connection, payload: TrainingPlanCreate
) -> dict[str, object]:
    detect_topic_prerequisites(connection)

    topics = connection.execute(
        """
        SELECT id, name, description, category, difficulty_level,
               is_foundational, is_production_critical, importance_score
        FROM topics
        """
    ).fetchall()
    if not topics:
        raise PlanGenerationError(
            "Identify topics from at least one document before generating a plan."
        )

    topic_by_id = {topic["id"]: topic for topic in topics}
    prerequisites: dict[str, set[str]] = {topic["id"]: set() for topic in topics}
    edges = connection.execute(
        "SELECT topic_id, prerequisite_topic_id FROM topic_prerequisites"
    ).fetchall()
    for edge in edges:
        prerequisites[edge["topic_id"]].add(edge["prerequisite_topic_id"])

    skill_level = payload.learner_skill_level
    weekly_hours = (
        payload.hours_per_week
        if payload.hours_per_week is not None
        else float(payload.available_hours_per_day) * 7
    )
    hours_per_day = (
        payload.available_hours_per_day
        if payload.available_hours_per_day is not None
        else weekly_hours / 7
    )
    if hours_per_day < 0.01:
        raise PlanGenerationError(
            "Available study time must be at least 0.01 hours per day."
        )

    goal_tokens = _goal_tokens(payload.learner_goal)
    direct_matches = {
        topic["id"]
        for topic in topics
        if _goal_matches(topic, goal_tokens)
    }
    if direct_matches:
        relevant_ids = _prerequisite_closure(direct_matches, prerequisites)
        required_ids = set(relevant_ids)
    else:
        relevant_ids = set(topic_by_id)
        mandatory_roots = {
            topic["id"]
            for topic in topics
            if topic["is_foundational"] or topic["is_production_critical"]
        }
        required_ids = (
            _prerequisite_closure(mandatory_roots, prerequisites)
            if mandatory_roots
            else set(relevant_ids)
        )

    known_terms = {
        normalize_topic_name(value) for value in payload.existing_knowledge
    }
    known_ids = {
        topic["id"]
        for topic in topics
        if _is_known(topic, known_terms)
    }
    relevant_ids.difference_update(known_ids)
    required_ids.difference_update(known_ids)
    if not relevant_ids:
        raise PlanGenerationError(
            "No unmastered topics match this learning goal."
        )

    dependants: dict[str, set[str]] = {topic["id"]: set() for topic in topics}
    for topic_id, required in prerequisites.items():
        for prerequisite_id in required:
            dependants[prerequisite_id].add(topic_id)
    priorities = {
        topic["id"]: _topic_priority(
            topic, skill_level, len(dependants[topic["id"]])
        )
        for topic in topics
    }
    relevant_edges = [
        (topic_id, prerequisite_id)
        for topic_id in relevant_ids
        for prerequisite_id in prerequisites[topic_id]
        if prerequisite_id in relevant_ids
    ]
    ordered_ids = topological_sort(
        list(relevant_ids),
        relevant_edges,
        {topic_id: priorities[topic_id][0] for topic_id in relevant_ids},
    )
    ordered_topics = [topic_by_id[topic_id] for topic_id in ordered_ids]

    start_date, end_date, duration_days = _resolve_plan_dates(payload)
    total_capacity = round(hours_per_day * duration_days, 2)
    topic_hours = {
        topic_id: _estimated_topic_hours(topic_by_id[topic_id], skill_level)
        for topic_id in relevant_ids
    }
    required_hours = round(
        sum(topic_hours[topic_id] for topic_id in required_ids), 2
    )
    if required_hours > total_capacity:
        raise InsufficientStudyTimeError(
            f"Required goal and prerequisite topics need about {required_hours:.2f} "
            f"hours, but the selected duration provides {total_capacity:.2f} hours. "
            "Increase daily study time or target duration."
        )

    selected_ids = set(required_ids)
    deferred_ids: set[str] = set()
    remaining_capacity = round(total_capacity - required_hours, 2)
    for topic_id in ordered_ids:
        if topic_id in selected_ids:
            continue
        if any(
            prerequisite_id not in selected_ids and prerequisite_id not in known_ids
            for prerequisite_id in prerequisites[topic_id]
        ):
            deferred_ids.add(topic_id)
            continue
        needed_hours = topic_hours[topic_id]
        if needed_hours <= remaining_capacity:
            selected_ids.add(topic_id)
            remaining_capacity = round(remaining_capacity - needed_hours, 2)
        else:
            deferred_ids.add(topic_id)

    included_ids = selected_ids | deferred_ids
    included_topics = [topic for topic in ordered_topics if topic["id"] in included_ids]
    if not selected_ids:
        raise PlanGenerationError("No topics fit the selected learning plan.")

    activities = _build_activities(
        included_topics,
        included_ids,
        priorities,
        prerequisites,
        known_ids,
        payload.learner_goal,
        skill_level,
    )
    scheduled_activity_ids = {
        activity.id for activity in activities if activity.topic_id in selected_ids
    }
    sessions = _schedule_activities(
        [activity for activity in activities if activity.id in scheduled_activity_ids],
        start_date,
        duration_days,
        float(hours_per_day),
    )

    plan_id = str(uuid4())
    now = date.today().isoformat()
    deferred_names = [topic_by_id[topic_id]["name"] for topic_id in ordered_ids if topic_id in deferred_ids]
    with connection:
        connection.execute(
            """
            INSERT INTO training_plans
                (id, learner_goal, hours_per_week, start_date, end_date, status,
                 created_at, updated_at, learner_skill_level,
                 available_hours_per_day, target_duration_days,
                 existing_knowledge_json, deferred_topics_json, generation_method)
            VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, 'rule_based')
            """,
            (
                plan_id,
                payload.learner_goal,
                weekly_hours,
                start_date.isoformat(),
                end_date.isoformat(),
                now,
                now,
                skill_level,
                hours_per_day,
                duration_days,
                json.dumps(payload.existing_knowledge),
                json.dumps(deferred_names),
            ),
        )
        for activity in activities:
            connection.execute(
                """
                INSERT INTO plan_items
                    (id, plan_id, topic_id, title, order_index, estimated_hours,
                     activity_type, learning_objective, practice_activity,
                     revision_activity, priority_score, priority_rationale)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    activity.id,
                    plan_id,
                    activity.topic_id,
                    activity.title,
                    activity.order_index,
                    activity.estimated_hours,
                    activity.activity_type,
                    activity.learning_objective,
                    activity.practice_activity,
                    activity.revision_activity,
                    activity.priority_score,
                    activity.priority_rationale,
                ),
            )
            connection.executemany(
                """
                INSERT INTO plan_item_prerequisites
                    (plan_item_id, prerequisite_item_id)
                VALUES (?, ?)
                """,
                [
                    (activity.id, prerequisite_id)
                    for prerequisite_id in activity.prerequisite_item_ids
                ],
            )

        connection.executemany(
            """
            INSERT INTO plan_item_sessions
                (id, plan_item_id, session_index, scheduled_date, scheduled_hours)
            VALUES (?, ?, ?, ?, ?)
            """,
            [
                (str(uuid4()), item_id, index, scheduled_date, scheduled_hours)
                for item_id, index, scheduled_date, scheduled_hours in sessions
            ],
        )

    plan = get_training_plan(connection, plan_id)
    if plan is None:
        raise RuntimeError("The newly created training plan could not be retrieved.")
    return plan


def get_training_plan(
    connection: sqlite3.Connection, plan_id: str
) -> dict[str, object] | None:
    row = connection.execute(
        "SELECT * FROM training_plans WHERE id = ?", (plan_id,)
    ).fetchone()
    if row is None:
        return None

    plan = dict(row)
    plan["existing_knowledge"] = json.loads(plan.pop("existing_knowledge_json"))
    plan["deferred_topics"] = json.loads(plan.pop("deferred_topics_json"))
    items = connection.execute(
        """
        SELECT pi.id, pi.topic_id, pi.title, pi.order_index,
               pi.estimated_hours, pi.activity_type, pi.learning_objective,
               pi.practice_activity, pi.revision_activity, pi.priority_score,
               pi.priority_rationale
        FROM plan_items AS pi
        WHERE pi.plan_id = ?
        ORDER BY pi.order_index
        """,
        (plan_id,),
    ).fetchall()
    plan["items"] = []
    for item_row in items:
        item = dict(item_row)
        item["prerequisite_item_ids"] = [
            dependency["prerequisite_item_id"]
            for dependency in connection.execute(
                """
                SELECT prerequisite_item_id
                FROM plan_item_prerequisites
                WHERE plan_item_id = ?
                ORDER BY prerequisite_item_id
                """,
                (item["id"],),
            ).fetchall()
        ]
        item["sessions"] = [
            {
                "session_index": session["session_index"],
                "scheduled_date": session["scheduled_date"],
                "scheduled_hours": session["scheduled_hours"],
            }
            for session in connection.execute(
                """
                SELECT session_index, scheduled_date, scheduled_hours
                FROM plan_item_sessions
                WHERE plan_item_id = ?
                ORDER BY session_index
                """,
                (item["id"],),
            ).fetchall()
        ]
        plan["items"].append(item)
    return plan
