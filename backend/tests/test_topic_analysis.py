from io import BytesIO
import sqlite3

import pymupdf
from docx import Document
from fastapi.testclient import TestClient

from app.main import app


def create_pdf(text: str) -> bytes:
    document = pymupdf.open()
    page = document.new_page()
    page.insert_text((72, 72), text)
    content = document.tobytes()
    document.close()
    return content


def create_docx(text: str) -> bytes:
    document = Document()
    document.add_paragraph(text)
    stream = BytesIO()
    document.save(stream)
    return stream.getvalue()


def create_docx_sections(sections: list[tuple[str, str]]) -> bytes:
    document = Document()
    for heading, text in sections:
        document.add_heading(heading, level=1)
        document.add_paragraph(text)
    stream = BytesIO()
    document.save(stream)
    return stream.getvalue()


def upload_pdf(client: TestClient, filename: str, text: str) -> str:
    response = client.post(
        "/api/v1/materials",
        files={"file": (filename, create_pdf(text), "application/pdf")},
    )
    assert response.status_code == 201
    return response.json()["id"]


def upload_docx(client: TestClient, filename: str, text: str) -> str:
    response = client.post(
        "/api/v1/materials",
        files={
            "file": (
                filename,
                create_docx(text),
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    )
    assert response.status_code == 201
    return response.json()["id"]


def test_identify_topics_deduplicates_and_links_source_chunks(tmp_path, monkeypatch):
    database_path = tmp_path / "topics.sqlite3"
    monkeypatch.setattr("app.main.DATABASE_PATH", database_path)
    monkeypatch.setattr("app.api.routes.materials.UPLOAD_DIR", tmp_path / "uploads")

    with TestClient(app) as client:
        material_id = upload_pdf(
            client,
            "backend.pdf",
            "Programming fundamentals include variables and functions. "
            "SQL and relational databases store structured information. "
            "SQL queries retrieve relational database records.",
        )
        identified = client.post(
            f"/api/v1/materials/{material_id}/topics/identify"
        )
        repeated = client.post(
            f"/api/v1/materials/{material_id}/topics/identify"
        )
        listed = client.get("/api/v1/topics")

    assert identified.status_code == 200
    assert identified.json()["method"] == "rule_based"
    names = [topic["name"] for topic in identified.json()["items"]]
    assert set(names) == {
        "Programming Fundamentals",
        "SQL and Relational Databases",
    }
    assert repeated.json()["identified_count"] == 2
    assert listed.json()["total"] == 2

    for topic in identified.json()["items"]:
        assert topic["source_material_ids"] == [material_id]
        assert topic["source_chunk_ids"]
        assert 0 <= topic["importance_score"] <= 1
        assert "Importance =" in topic["rationale"]


def test_identify_stack_from_docx_terms(tmp_path, monkeypatch):
    database_path = tmp_path / "topics.sqlite3"
    monkeypatch.setattr("app.main.DATABASE_PATH", database_path)
    monkeypatch.setattr("app.api.routes.materials.UPLOAD_DIR", tmp_path / "uploads")

    with TestClient(app) as client:
        material_id = upload_docx(
            client,
            "stack.docx",
            "Stack, Push, Pop, Overflow, Underflow, Array Implementation.",
        )
        identified = client.post(
            f"/api/v1/materials/{material_id}/topics/identify"
        )

    assert identified.status_code == 200
    response = identified.json()
    assert response["identified_count"] == 1
    stack = response["items"][0]
    assert stack["name"] == "Stack"
    assert stack["category"] == "programming"
    assert stack["difficulty_level"] == "intermediate"
    assert stack["is_foundational"] is True
    assert stack["importance_score"] == 0.575
    assert stack["source_material_ids"] == [material_id]
    assert stack["source_chunk_ids"]


def test_updated_importance_score_is_reflected_in_rationale(tmp_path, monkeypatch):
    database_path = tmp_path / "topics.sqlite3"
    monkeypatch.setattr("app.main.DATABASE_PATH", database_path)
    monkeypatch.setattr("app.api.routes.materials.UPLOAD_DIR", tmp_path / "uploads")

    with TestClient(app) as client:
        first_upload = client.post(
            "/api/v1/materials",
            files={
                "file": (
                    "stack-intro.docx",
                    create_docx("Stack is a data structure."),
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                )
            },
        )
        first_identification = client.post(
            f"/api/v1/materials/{first_upload.json()['id']}/topics/identify"
        )
        second_upload = client.post(
            "/api/v1/materials",
            files={
                "file": (
                    "stack-details.docx",
                    create_docx_sections(
                        [
                            ("Stack", "Push and pop operations."),
                            ("Stack", "Stack overflow and underflow."),
                            ("Stack", "Array implementation of stack."),
                            ("Stack", "The stack data structure."),
                        ]
                    ),
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                )
            },
        )
        second_identification = client.post(
            f"/api/v1/materials/{second_upload.json()['id']}/topics/identify"
        )

    assert first_upload.status_code == 201
    assert first_identification.status_code == 200
    assert second_upload.status_code == 201
    assert second_identification.status_code == 200
    stack = second_identification.json()["items"][0]
    assert stack["importance_score"] == 0.622
    assert "(0.622)." in stack["rationale"]


def test_generic_push_and_pop_terms_do_not_identify_stack(tmp_path, monkeypatch):
    database_path = tmp_path / "topics.sqlite3"
    monkeypatch.setattr("app.main.DATABASE_PATH", database_path)
    monkeypatch.setattr("app.api.routes.materials.UPLOAD_DIR", tmp_path / "uploads")

    with TestClient(app) as client:
        material_id = upload_docx(
            client,
            "unrelated.docx",
            "Pop music and push notifications are unrelated to this example.",
        )
        identified = client.post(
            f"/api/v1/materials/{material_id}/topics/identify"
        )

    assert identified.status_code == 422
    assert identified.json()["detail"] == (
        "No recognizable topics or useful section headings were found."
    )


def test_topic_identification_deduplicates_topics_across_materials(
    tmp_path, monkeypatch
):
    database_path = tmp_path / "topics.sqlite3"
    monkeypatch.setattr("app.main.DATABASE_PATH", database_path)
    monkeypatch.setattr("app.api.routes.materials.UPLOAD_DIR", tmp_path / "uploads")

    with TestClient(app) as client:
        first_material = upload_pdf(
            client, "first.pdf", "Unit testing helps validate small code units."
        )
        second_material = upload_pdf(
            client, "second.pdf", "Automated testing includes unit testing."
        )
        client.post(f"/api/v1/materials/{first_material}/topics/identify")
        client.post(f"/api/v1/materials/{second_material}/topics/identify")
        topics = client.get("/api/v1/topics").json()["items"]

    unit_testing = next(topic for topic in topics if topic["name"] == "Unit Testing")
    assert len(topics) == 1
    assert set(unit_testing["source_material_ids"]) == {
        first_material,
        second_material,
    }
    assert len(unit_testing["source_chunk_ids"]) == 2


def test_topic_details_and_identification_validation(tmp_path, monkeypatch):
    database_path = tmp_path / "topics.sqlite3"
    monkeypatch.setattr("app.main.DATABASE_PATH", database_path)
    monkeypatch.setattr("app.api.routes.materials.UPLOAD_DIR", tmp_path / "uploads")

    with TestClient(app) as client:
        missing_material = client.post(
            "/api/v1/materials/missing/topics/identify"
        )
        material_id = upload_pdf(client, "unknown.pdf", "General overview.")
        no_topics = client.post(
            f"/api/v1/materials/{material_id}/topics/identify"
        )
        unknown_topic = client.get("/api/v1/topics/missing")

    assert missing_material.status_code == 404
    assert no_topics.status_code == 422
    assert unknown_topic.status_code == 404


def test_topic_migration_is_additive_and_idempotent(tmp_path):
    database_path = tmp_path / "legacy.sqlite3"
    connection = sqlite3.connect(database_path)
    connection.executescript(
        """
        CREATE TABLE topics (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL UNIQUE,
            description TEXT,
            is_foundational INTEGER NOT NULL DEFAULT 0,
            is_production_critical INTEGER NOT NULL DEFAULT 0,
            confidence REAL,
            rationale TEXT
        );
        CREATE TABLE training_plans (
            id TEXT PRIMARY KEY,
            learner_goal TEXT NOT NULL,
            hours_per_week REAL NOT NULL,
            start_date TEXT,
            end_date TEXT,
            status TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        CREATE TABLE plan_items (
            id TEXT PRIMARY KEY,
            plan_id TEXT NOT NULL,
            topic_id TEXT,
            title TEXT NOT NULL,
            order_index INTEGER NOT NULL,
            estimated_hours REAL NOT NULL
        );
        INSERT INTO topics (id, name) VALUES ('old-topic', 'Existing topic');
        INSERT INTO training_plans
            (id, learner_goal, hours_per_week, status, created_at, updated_at)
        VALUES ('old-plan', 'Existing goal', 14, 'active', '2026-01-01', '2026-01-01');
        """
    )
    connection.close()

    from app.db.database import initialize_database

    initialize_database(database_path)
    initialize_database(database_path)

    connection = sqlite3.connect(database_path)
    columns = {
        row[1] for row in connection.execute("PRAGMA table_info(topics)").fetchall()
    }
    plan_columns = {
        row[1]
        for row in connection.execute("PRAGMA table_info(training_plans)").fetchall()
    }
    item_columns = {
        row[1] for row in connection.execute("PRAGMA table_info(plan_items)").fetchall()
    }
    existing = connection.execute(
        "SELECT name FROM topics WHERE id = 'old-topic'"
    ).fetchone()
    plan = connection.execute(
        "SELECT available_hours_per_day FROM training_plans WHERE id = 'old-plan'"
    ).fetchone()
    connection.close()

    assert {"category", "difficulty_level", "importance_score"} <= columns
    assert {
        "learner_skill_level",
        "available_hours_per_day",
        "target_duration_days",
        "existing_knowledge_json",
        "deferred_topics_json",
        "generation_method",
    } <= plan_columns
    assert {
        "activity_type",
        "learning_objective",
        "practice_activity",
        "revision_activity",
        "priority_score",
        "priority_rationale",
    } <= item_columns
    assert existing == ("Existing topic",)
    assert plan == (2.0,)
