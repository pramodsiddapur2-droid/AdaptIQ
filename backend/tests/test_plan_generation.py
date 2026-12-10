import sqlite3

import pymupdf
from fastapi.testclient import TestClient

from app.main import app
from app.services.plan_generation import _topic_priority


def create_pdf(text: str) -> bytes:
    document = pymupdf.open()
    document.new_page().insert_text((72, 72), text)
    content = document.tobytes()
    document.close()
    return content


def setup_client(tmp_path, monkeypatch):
    database_path = tmp_path / "plans.sqlite3"
    monkeypatch.setattr("app.main.DATABASE_PATH", database_path)
    monkeypatch.setattr("app.api.routes.materials.UPLOAD_DIR", tmp_path / "uploads")
    return database_path, TestClient(app)


def upload_and_identify(client: TestClient, text: str) -> str:
    uploaded = client.post(
        "/api/v1/materials",
        files={"file": ("learning.pdf", create_pdf(text), "application/pdf")},
    )
    assert uploaded.status_code == 201
    material_id = uploaded.json()["id"]
    identified = client.post(f"/api/v1/materials/{material_id}/topics/identify")
    assert identified.status_code == 200
    return material_id


def test_plan_generation_respects_prerequisites_and_daily_capacity(
    tmp_path, monkeypatch
):
    _, client = setup_client(tmp_path, monkeypatch)
    with client:
        upload_and_identify(
            client,
            "Programming Fundamentals. HTTP and Networking Fundamentals. "
            "REST API Design.",
        )
        response = client.post(
            "/api/v1/plans",
            json={
                "learner_goal": "Learn REST API Design",
                "learner_skill_level": "beginner",
                "available_hours_per_day": 1.5,
                "target_duration_days": 30,
            },
        )
        retrieved = client.get(f"/api/v1/plans/{response.json()['id']}")

    assert response.status_code == 201, response.text
    plan = response.json()
    assert plan["generation_method"] == "rule_based"
    assert plan["learner_skill_level"] == "beginner"
    assert plan["available_hours_per_day"] == 1.5
    assert plan["target_duration_days"] == 30
    assert plan["deferred_topics"] == []

    items = plan["items"]
    assert len(items) == 9
    assert {item["activity_type"] for item in items} == {
        "learning",
        "practice",
        "revision",
    }
    topic_sequence = []
    for item in items:
        if not topic_sequence or topic_sequence[-1] != item["topic_id"]:
            topic_sequence.append(item["topic_id"])
        assert item["learning_objective"]
        assert item["priority_rationale"]
        assert item["sessions"]
        assert all(session["scheduled_hours"] <= 1.5 for session in item["sessions"])

    topic_names_response = client.get("/api/v1/topics").json()["items"]
    names_by_id = {topic["id"]: topic["name"] for topic in topic_names_response}
    ordered_names = [names_by_id[topic_id] for topic_id in topic_sequence]
    assert ordered_names.index("Programming Fundamentals") < ordered_names.index(
        "REST API Design"
    )
    assert ordered_names.index(
        "HTTP and Networking Fundamentals"
    ) < ordered_names.index("REST API Design")

    daily_totals = {}
    for item in items:
        for session in item["sessions"]:
            daily_totals[session["scheduled_date"]] = (
                daily_totals.get(session["scheduled_date"], 0)
                + session["scheduled_hours"]
            )
    assert all(hours <= 1.5001 for hours in daily_totals.values()), max(
        daily_totals.items(), key=lambda entry: entry[1]
    )

    rest_learning = next(
        item
        for item in items
        if names_by_id[item["topic_id"]] == "REST API Design"
        and item["activity_type"] == "learning"
    )
    prerequisites = {item["id"] for item in items if item["activity_type"] == "revision"}
    assert set(rest_learning["prerequisite_item_ids"]) <= prerequisites

    assert retrieved.status_code == 200
    assert len(retrieved.json()["items"]) == 9


def test_plan_generation_fails_explicitly_when_required_work_cannot_fit(
    tmp_path, monkeypatch
):
    database_path, client = setup_client(tmp_path, monkeypatch)
    with client:
        upload_and_identify(
            client,
            "Programming Fundamentals. HTTP and Networking Fundamentals. "
            "REST API Design.",
        )
        response = client.post(
            "/api/v1/plans",
            json={
                "learner_goal": "Learn REST API Design",
                "available_hours_per_day": 0.25,
                "target_duration_days": 1,
            },
        )

    assert response.status_code == 422
    assert "need about" in response.json()["detail"]
    connection = sqlite3.connect(database_path)
    plan_count = connection.execute(
        "SELECT COUNT(*) FROM training_plans"
    ).fetchone()[0]
    connection.close()
    assert plan_count == 0


def test_plan_generation_defers_optional_topics_and_skips_known_topics(
    tmp_path, monkeypatch
):
    _, client = setup_client(tmp_path, monkeypatch)
    with client:
        upload_and_identify(
            client,
            "Programming Fundamentals. Object-Oriented Programming.",
        )
        response = client.post(
            "/api/v1/plans",
            json={
                "learner_goal": "General personal growth",
                "learner_skill_level": "beginner",
                "available_hours_per_day": 0.25,
                "target_duration_days": 10,
            },
        )

    assert response.status_code == 201, response.text
    plan = response.json()
    assert plan["deferred_topics"] == ["Object-Oriented Programming"]
    assert {
        item["activity_type"] for item in plan["items"]
    } == {"learning", "practice", "revision"}
    assert all(
        session["scheduled_hours"] <= 0.25
        for item in plan["items"]
        for session in item["sessions"]
    )


def test_existing_knowledge_satisfies_prerequisites_without_plan_items(
    tmp_path, monkeypatch
):
    _, client = setup_client(tmp_path, monkeypatch)
    with client:
        upload_and_identify(
            client,
            "Programming Fundamentals. HTTP and Networking Fundamentals. "
            "REST API Design.",
        )
        response = client.post(
            "/api/v1/plans",
            json={
                "learner_goal": "Learn REST API Design",
                "available_hours_per_day": 2,
                "target_duration_days": 30,
                "existing_knowledge": [
                    "Programming Fundamentals",
                    "HTTP and Networking Fundamentals",
                ],
            },
        )
        topics = client.get("/api/v1/topics").json()["items"]

    assert response.status_code == 201, response.text
    plan = response.json()
    topic_ids = {item["topic_id"] for item in plan["items"]}
    names_by_id = {topic["id"]: topic["name"] for topic in topics}
    assert {names_by_id[topic_id] for topic_id in topic_ids} == {"REST API Design"}
    learning_item = next(
        item for item in plan["items"] if item["activity_type"] == "learning"
    )
    assert not learning_item["prerequisite_item_ids"]


def test_priority_adjusts_for_learner_skill_and_invalid_plan_inputs(tmp_path, monkeypatch):
    topic = {
        "importance_score": 0.6,
        "is_foundational": 1,
        "is_production_critical": 0,
        "difficulty_level": "beginner",
    }
    beginner_priority, _ = _topic_priority(topic, "beginner", 0)
    advanced_priority, _ = _topic_priority(topic, "advanced", 0)
    assert beginner_priority > advanced_priority

    _, client = setup_client(tmp_path, monkeypatch)
    with client:
        no_topics = client.post(
            "/api/v1/plans",
            json={
                "learner_goal": "Learn APIs",
                "available_hours_per_day": 2,
                "target_duration_days": 30,
            },
        )
        invalid_hours = client.post(
            "/api/v1/plans",
            json={
                "learner_goal": "Learn APIs",
                "available_hours_per_day": 25,
                "target_duration_days": 30,
            },
        )
        blank_goal = client.post(
            "/api/v1/plans",
            json={
                "learner_goal": "   ",
                "available_hours_per_day": 2,
                "target_duration_days": 30,
            },
        )

    assert no_topics.status_code == 422
    assert invalid_hours.status_code == 422
    assert blank_goal.status_code == 422
