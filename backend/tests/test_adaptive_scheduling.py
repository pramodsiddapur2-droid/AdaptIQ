import sqlite3
from datetime import date
from uuid import uuid4

import pymupdf
from fastapi.testclient import TestClient

from app.main import app


def create_pdf(text: str) -> bytes:
    document = pymupdf.open()
    document.new_page().insert_text((72, 72), text)
    content = document.tobytes()
    document.close()
    return content


def setup_client(tmp_path, monkeypatch):
    database_path = tmp_path / "scheduling.sqlite3"
    monkeypatch.setattr("app.main.DATABASE_PATH", database_path)
    monkeypatch.setattr("app.api.routes.materials.UPLOAD_DIR", tmp_path / "uploads")
    return database_path, TestClient(app)


def create_plan(client: TestClient, text: str, goal: str, hours: float, days: int):
    uploaded = client.post(
        "/api/v1/materials",
        files={"file": ("learning.pdf", create_pdf(text), "application/pdf")},
    )
    assert uploaded.status_code == 201, uploaded.text
    identified = client.post(
        f"/api/v1/materials/{uploaded.json()['id']}/topics/identify"
    )
    assert identified.status_code == 200, identified.text
    response = client.post(
        "/api/v1/plans",
        json={
            "learner_goal": goal,
            "available_hours_per_day": hours,
            "target_duration_days": days,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_adaptation_preserves_completed_sessions_and_progress(
    tmp_path, monkeypatch
):
    database_path, client = setup_client(tmp_path, monkeypatch)
    with client:
        plan = create_plan(
            client,
            "Programming Fundamentals. HTTP and Networking Fundamentals. "
            "REST API Design.",
            "Learn REST API Design",
            1.5,
            30,
        )
        completed_item = next(
            item
            for item in plan["items"]
            if item["activity_type"] == "learning"
            and item["sessions"]
        )
        connection = sqlite3.connect(database_path)
        connection.execute(
            """
            INSERT INTO progress_entries
                (id, plan_item_id, status, hours_completed, completed_at, notes, updated_at)
            VALUES (?, ?, 'completed', ?, ?, ?, ?)
            """,
            (
                str(uuid4()),
                completed_item["id"],
                completed_item["estimated_hours"],
                date.today().isoformat(),
                "Done",
                date.today().isoformat(),
            ),
        )
        connection.commit()
        original_sessions = connection.execute(
            """
            SELECT session_index, scheduled_date, scheduled_hours
            FROM plan_item_sessions
            WHERE plan_item_id = ? ORDER BY session_index
            """,
            (completed_item["id"],),
        ).fetchall()
        original_progress = connection.execute(
            """
            SELECT id, plan_item_id, status, hours_completed, completed_at, notes, updated_at
            FROM progress_entries WHERE plan_item_id = ?
            """,
            (completed_item["id"],),
        ).fetchall()
        connection.close()

        adapted = client.patch(
            f"/api/v1/plans/{plan['id']}/schedule",
            json={"available_hours_per_day": 0.5},
        )

    assert adapted.status_code == 200, adapted.text
    result = adapted.json()
    assert result["schedule_message"]
    adapted_item_by_id = {item["id"]: item for item in result["items"]}
    assert adapted_item_by_id[completed_item["id"]]["sessions"] == [
        {
            "session_index": index,
            "scheduled_date": scheduled_date,
            "scheduled_hours": hours,
        }
        for index, scheduled_date, hours in original_sessions
    ]
    assert all(
        session["scheduled_hours"] <= 0.5
        for item in result["items"]
        if item["id"] != completed_item["id"]
        for session in item["sessions"]
    )
    assert all(
        item["sessions"]
        for item in result["items"]
        if item["id"] != completed_item["id"]
    )
    daily_totals = {}
    for item in result["items"]:
        if item["id"] == completed_item["id"]:
            continue
        for session in item["sessions"]:
            daily_totals[session["scheduled_date"]] = (
                daily_totals.get(session["scheduled_date"], 0)
                + session["scheduled_hours"]
            )
    assert all(hours <= 0.5 for hours in daily_totals.values())

    connection = sqlite3.connect(database_path)
    progress_after = connection.execute(
        """
        SELECT id, plan_item_id, status, hours_completed, completed_at, notes, updated_at
        FROM progress_entries WHERE plan_item_id = ?
        """,
        (completed_item["id"],),
    ).fetchall()
    connection.close()
    assert progress_after == original_progress


def test_adaptation_schedules_previously_deferred_topics(
    tmp_path, monkeypatch
):
    _, client = setup_client(tmp_path, monkeypatch)
    with client:
        plan = create_plan(
            client,
            "Programming Fundamentals. Object-Oriented Programming.",
            "General personal growth",
            0.25,
            10,
        )
        assert plan["deferred_topics"] == ["Object-Oriented Programming"]
        topics_by_id = {
            topic["id"]: topic["name"]
            for topic in client.get("/api/v1/topics").json()["items"]
        }
        oop_items = [
            item
            for item in plan["items"]
            if topics_by_id.get(item["topic_id"])
            == "Object-Oriented Programming"
        ]
        assert oop_items
        assert all(not item["sessions"] for item in oop_items)

        adapted = client.patch(
            f"/api/v1/plans/{plan['id']}/schedule",
            json={"available_hours_per_day": 1.0},
        )

    assert adapted.status_code == 200, adapted.text
    result = adapted.json()
    assert result["deferred_topics"] == []
    assert all(
        item["sessions"]
        for item in result["items"]
        if item["id"] in {deferred["id"] for deferred in oop_items}
    )
    assert result["available_hours_per_day"] == 1.0
    assert result["hours_per_week"] == 7.0


def test_adaptation_schedules_only_remaining_in_progress_hours(
    tmp_path, monkeypatch
):
    database_path, client = setup_client(tmp_path, monkeypatch)
    with client:
        plan = create_plan(
            client,
            "Programming Fundamentals. HTTP and Networking Fundamentals. "
            "REST API Design.",
            "Learn REST API Design",
            1.5,
            30,
        )
        target_item = next(
            item
            for item in plan["items"]
            if item["activity_type"] == "learning"
        )
        item_id = target_item["id"]
        estimated_hours = target_item["estimated_hours"]
        completed_hours = 0.4
        connection = sqlite3.connect(database_path)
        connection.execute(
            """
            INSERT INTO progress_entries
                (id, plan_item_id, status, hours_completed, completed_at, notes, updated_at)
            VALUES (?, ?, 'in_progress', ?, NULL, ?, ?)
            """,
            (
                str(uuid4()),
                item_id,
                completed_hours,
                "In progress",
                date.today().isoformat(),
            ),
        )
        connection.commit()
        connection.close()

        adapted = client.patch(
            f"/api/v1/plans/{plan['id']}/schedule",
            json={"available_hours_per_day": 0.75},
        )

    assert adapted.status_code == 200, adapted.text
    adapted_item = next(
        activity
        for activity in adapted.json()["items"]
        if activity["id"] == item_id
    )
    scheduled_hours = sum(
        session["scheduled_hours"] for session in adapted_item["sessions"]
    )
    assert abs(scheduled_hours - (estimated_hours - completed_hours)) < 0.0001
    connection = sqlite3.connect(database_path)
    progress = connection.execute(
        "SELECT status, hours_completed FROM progress_entries WHERE plan_item_id = ?",
        (item_id,),
    ).fetchone()
    connection.close()
    assert progress == ("in_progress", completed_hours)


def test_insufficient_time_does_not_change_schedule_or_plan(
    tmp_path, monkeypatch
):
    database_path, client = setup_client(tmp_path, monkeypatch)
    with client:
        plan = create_plan(
            client,
            "Programming Fundamentals. HTTP and Networking Fundamentals. "
            "REST API Design.",
            "Learn REST API Design",
            1.5,
            30,
        )
        connection = sqlite3.connect(database_path)
        original_sessions = connection.execute(
            """
            SELECT plan_item_id, session_index, scheduled_date, scheduled_hours
            FROM plan_item_sessions ORDER BY plan_item_id, session_index
            """
        ).fetchall()
        original_plan = connection.execute(
            """
            SELECT hours_per_week, available_hours_per_day, deferred_topics_json
            FROM training_plans WHERE id = ?
            """,
            (plan["id"],),
        ).fetchone()
        connection.close()

        adapted = client.patch(
            f"/api/v1/plans/{plan['id']}/schedule",
            json={"available_hours_per_day": 0.01},
        )

    assert adapted.status_code == 422
    assert "foundational and production-critical" in adapted.json()["detail"]
    connection = sqlite3.connect(database_path)
    sessions_after = connection.execute(
        """
        SELECT plan_item_id, session_index, scheduled_date, scheduled_hours
        FROM plan_item_sessions ORDER BY plan_item_id, session_index
        """
    ).fetchall()
    plan_after = connection.execute(
        """
        SELECT hours_per_week, available_hours_per_day, deferred_topics_json
        FROM training_plans WHERE id = ?
        """,
        (plan["id"],),
    ).fetchone()
    connection.close()
    assert sessions_after == original_sessions
    assert plan_after == original_plan


def test_schedule_rejects_invalid_availability_and_unknown_plans(
    tmp_path, monkeypatch
):
    _, client = setup_client(tmp_path, monkeypatch)
    with client:
        missing_hours = client.patch(
            f"/api/v1/plans/{uuid4()}/schedule",
            json={},
        )
        mismatched_hours = client.patch(
            f"/api/v1/plans/{uuid4()}/schedule",
            json={"hours_per_week": 8, "available_hours_per_day": 1},
        )
        unknown_plan = client.patch(
            f"/api/v1/plans/{uuid4()}/schedule",
            json={"available_hours_per_day": 1},
        )

    assert missing_hours.status_code == 422
    assert mismatched_hours.status_code == 422
    assert unknown_plan.status_code == 404
