import sqlite3

import pymupdf
from fastapi.testclient import TestClient
import pytest

from app.main import app
from app.services.prerequisites import (
    PrerequisiteCycleError,
    topological_sort,
)


def create_pdf(text: str) -> bytes:
    document = pymupdf.open()
    document.new_page().insert_text((72, 72), text)
    content = document.tobytes()
    document.close()
    return content


def test_identification_detects_prerequisites_and_returns_graph(
    tmp_path, monkeypatch
):
    database_path = tmp_path / "graph.sqlite3"
    monkeypatch.setattr("app.main.DATABASE_PATH", database_path)
    monkeypatch.setattr("app.api.routes.materials.UPLOAD_DIR", tmp_path / "uploads")

    with TestClient(app) as client:
        uploaded = client.post(
            "/api/v1/materials",
            files={
                "file": (
                    "api.pdf",
                    create_pdf(
                        "Programming fundamentals support REST API design. "
                        "HTTP and networking fundamentals are also required."
                    ),
                    "application/pdf",
                )
            },
        )
        material_id = uploaded.json()["id"]
        identified = client.post(
            f"/api/v1/materials/{material_id}/topics/identify"
        )
        graph = client.get("/api/v1/knowledge-graph")
        detected = client.post("/api/v1/topics/prerequisites/detect")

    assert identified.status_code == 200
    assert graph.status_code == 200
    nodes = {node["name"]: node["id"] for node in graph.json()["nodes"]}
    assert set(nodes) == {
        "Programming Fundamentals",
        "HTTP and Networking Fundamentals",
        "REST API Design",
    }
    edges = {
        (edge["topic_id"], edge["prerequisite_topic_id"])
        for edge in graph.json()["edges"]
    }
    assert (
        nodes["REST API Design"],
        nodes["Programming Fundamentals"],
    ) in edges
    assert (
        nodes["REST API Design"],
        nodes["HTTP and Networking Fundamentals"],
    ) in edges
    assert detected.json()["total"] == 2


def test_topic_detail_returns_prerequisite_and_dependent_ids(tmp_path, monkeypatch):
    database_path = tmp_path / "graph.sqlite3"
    monkeypatch.setattr("app.main.DATABASE_PATH", database_path)
    monkeypatch.setattr("app.api.routes.materials.UPLOAD_DIR", tmp_path / "uploads")

    with TestClient(app) as client:
        uploaded = client.post(
            "/api/v1/materials",
            files={
                "file": (
                    "api.pdf",
                    create_pdf(
                        "Programming fundamentals support REST API design. "
                        "HTTP fundamentals support REST API design."
                    ),
                    "application/pdf",
                )
            },
        )
        material_id = uploaded.json()["id"]
        client.post(f"/api/v1/materials/{material_id}/topics/identify")
        graph = client.get("/api/v1/knowledge-graph").json()
        rest_id = next(
            node["id"] for node in graph["nodes"] if node["name"] == "REST API Design"
        )
        programming_id = next(
            node["id"]
            for node in graph["nodes"]
            if node["name"] == "Programming Fundamentals"
        )
        detail = client.get(f"/api/v1/topics/{programming_id}")

    assert rest_id in detail.json()["dependent_topic_ids"]


def test_knowledge_graph_infers_edges_for_existing_topics(tmp_path, monkeypatch):
    database_path = tmp_path / "graph.sqlite3"
    monkeypatch.setattr("app.main.DATABASE_PATH", database_path)

    with TestClient(app) as client:
        connection = sqlite3.connect(database_path)
        connection.executemany(
            """
            INSERT INTO topics
                (id, name, category, difficulty_level, importance_score, rationale)
            VALUES (?, ?, 'general', 'beginner', 0.5, 'seed')
            """,
            [
                ("programming", "Programming Fundamentals"),
                ("networking", "HTTP and Networking Fundamentals"),
                ("rest", "REST API Design"),
            ],
        )
        connection.commit()
        connection.close()

        graph = client.get("/api/v1/knowledge-graph")

    assert graph.status_code == 200
    ids_by_name = {node["name"]: node["id"] for node in graph.json()["nodes"]}
    edges = {
        (edge["topic_id"], edge["prerequisite_topic_id"])
        for edge in graph.json()["edges"]
    }
    assert edges == {
        (ids_by_name["REST API Design"], ids_by_name["Programming Fundamentals"]),
        (
            ids_by_name["REST API Design"],
            ids_by_name["HTTP and Networking Fundamentals"],
        ),
    }


def test_topological_sort_respects_dependencies_and_detects_cycles():
    order = topological_sort(
        ["foundation", "advanced"],
        [("advanced", "foundation")],
        priorities={"advanced": 1.0, "foundation": 0.1},
    )
    assert order == ["foundation", "advanced"]

    with pytest.raises(PrerequisiteCycleError):
        topological_sort(
            ["a", "b", "c"],
            [("a", "b"), ("b", "c"), ("c", "a")],
        )


def test_prerequisite_endpoint_rejects_existing_cycle_without_writing_rules(
    tmp_path, monkeypatch
):
    database_path = tmp_path / "graph.sqlite3"
    monkeypatch.setattr("app.main.DATABASE_PATH", database_path)
    with TestClient(app) as client:
        connection = sqlite3.connect(database_path)
        connection.executemany(
            """
            INSERT INTO topics
                (id, name, category, difficulty_level, importance_score)
            VALUES (?, ?, 'general', 'beginner', 0.5)
            """,
            [("topic-a", "Topic A"), ("topic-b", "Topic B")],
        )
        connection.executemany(
            """
            INSERT INTO topic_prerequisites (topic_id, prerequisite_topic_id)
            VALUES (?, ?)
            """,
            [("topic-a", "topic-b"), ("topic-b", "topic-a")],
        )
        connection.commit()
        connection.close()

        response = client.post("/api/v1/topics/prerequisites/detect")

        connection = sqlite3.connect(database_path)
        count = connection.execute(
            "SELECT COUNT(*) FROM topic_prerequisites"
        ).fetchone()[0]
        connection.close()

    assert response.status_code == 409
    assert "cycle" in response.json()["detail"].lower()
    assert count == 2
