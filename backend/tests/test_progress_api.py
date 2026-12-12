import pymupdf
from fastapi.testclient import TestClient

from app.main import app


def create_pdf(text: str) -> bytes:
    document = pymupdf.open()
    document.new_page().insert_text((72, 72), text)
    content = document.tobytes()
    document.close()
    return content


def create_plan(client: TestClient) -> dict:
    uploaded = client.post(
        "/api/v1/materials",
        files={
            "file": (
                "progress.pdf",
                create_pdf("Programming fundamentals and unit testing."),
                "application/pdf",
            )
        },
    )
    assert uploaded.status_code == 201
    identified = client.post(
        f"/api/v1/materials/{uploaded.json()['id']}/topics/identify"
    )
    assert identified.status_code == 200
    response = client.post(
        "/api/v1/plans",
        json={
            "learner_goal": "Learn Unit Testing",
            "available_hours_per_day": 2,
            "target_duration_days": 30,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def configure_test_storage(tmp_path, monkeypatch):
    database_path = tmp_path / "progress.sqlite3"
    monkeypatch.setattr("app.main.DATABASE_PATH", database_path)
    monkeypatch.setattr(
        "app.api.routes.materials.UPLOAD_DIR", tmp_path / "uploads"
    )
    return database_path


def test_progress_updates_and_retrieval_persist_across_restart(
    tmp_path, monkeypatch
):
    configure_test_storage(tmp_path, monkeypatch)

    with TestClient(app) as client:
        plan = create_plan(client)
        item = plan["items"][0]
        initial = client.get(f"/api/v1/plans/{plan['id']}/progress")
        started = client.patch(
            f"/api/v1/plans/{plan['id']}/items/{item['id']}/progress",
            json={"status": "in_progress", "hours_completed": 0.25},
        )
        reset = client.patch(
            f"/api/v1/plans/{plan['id']}/items/{item['id']}/progress",
            json={"status": "not_started"},
        )
        completed = client.patch(
            f"/api/v1/plans/{plan['id']}/items/{item['id']}/progress",
            json={
                "status": "completed",
                "hours_completed": item["estimated_hours"],
            },
        )
        adapted = client.patch(
            f"/api/v1/plans/{plan['id']}/schedule",
            json={"available_hours_per_day": 1},
        )
        progress = client.get(f"/api/v1/plans/{plan['id']}/progress")

    assert initial.status_code == 200
    assert initial.json()["total_items"] == len(plan["items"])
    assert initial.json()["completed_items"] == 0
    assert initial.json()["completion_percentage"] == 0
    assert started.status_code == 200
    assert started.json()["status"] == "in_progress"
    assert reset.status_code == 200
    assert reset.json()["status"] == "not_started"
    assert reset.json()["hours_completed"] == 0
    assert completed.status_code == 200
    assert completed.json()["status"] == "completed"
    assert completed.json()["completed_at"] is not None
    assert adapted.status_code == 200
    assert progress.status_code == 200
    assert progress.json()["completed_items"] == 1
    assert progress.json()["completion_percentage"] == round(
        100 / len(plan["items"]), 2
    )
    assert progress.json()["hours_completed"] == item["estimated_hours"]
    assert len(progress.json()["entries"]) == 1

    with TestClient(app) as restarted_client:
        persisted = restarted_client.get(
            f"/api/v1/plans/{plan['id']}/progress"
        )

    assert persisted.status_code == 200
    assert persisted.json() == progress.json()


def test_progress_rejects_unknown_items_invalid_status_and_hours(
    tmp_path, monkeypatch
):
    configure_test_storage(tmp_path, monkeypatch)

    with TestClient(app) as client:
        plan = create_plan(client)
        item = plan["items"][0]
        missing_item = client.patch(
            f"/api/v1/plans/{plan['id']}/items/missing/progress",
            json={"status": "completed"},
        )
        invalid_status = client.patch(
            f"/api/v1/plans/{plan['id']}/items/{item['id']}/progress",
            json={"status": "paused"},
        )
        invalid_hours = client.patch(
            f"/api/v1/plans/{plan['id']}/items/{item['id']}/progress",
            json={
                "status": "completed",
                "hours_completed": item["estimated_hours"] + 1,
            },
        )
        invalid_not_started = client.patch(
            f"/api/v1/plans/{plan['id']}/items/{item['id']}/progress",
            json={"status": "not_started", "hours_completed": 0.1},
        )
        missing_plan = client.get("/api/v1/plans/missing/progress")

    assert missing_item.status_code == 404
    assert invalid_status.status_code == 422
    assert invalid_hours.status_code == 422
    assert invalid_not_started.status_code == 422
    assert missing_plan.status_code == 404
