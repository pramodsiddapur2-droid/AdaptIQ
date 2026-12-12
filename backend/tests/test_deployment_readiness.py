from fastapi.testclient import TestClient
import pytest

from app.core.config import parse_cors_origins
from app.main import app


def configure_test_storage(tmp_path, monkeypatch):
    database_path = tmp_path / "readiness.sqlite3"
    upload_dir = tmp_path / "uploads"
    monkeypatch.setattr("app.main.DATABASE_PATH", database_path)
    monkeypatch.setattr("app.main.UPLOAD_DIR", upload_dir)
    monkeypatch.setattr("app.api.routes.materials.UPLOAD_DIR", upload_dir)
    return database_path, upload_dir


def test_readiness_checks_database_and_upload_storage(tmp_path, monkeypatch):
    _, upload_dir = configure_test_storage(tmp_path, monkeypatch)

    with TestClient(app) as client:
        response = client.get(
            "/health",
            headers={"Origin": "http://localhost:5173"},
        )
        liveness = client.get("/health/live")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "database": "ok",
        "uploads": "ok",
    }
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert upload_dir.is_dir()
    assert liveness.status_code == 200
    assert liveness.json() == {"status": "ok"}


def test_readiness_returns_service_unavailable_when_upload_storage_is_missing(
    tmp_path, monkeypatch
):
    _, upload_dir = configure_test_storage(tmp_path, monkeypatch)

    with TestClient(app) as client:
        upload_dir.rmdir()
        upload_dir.write_text("not a directory", encoding="utf-8")
        response = client.get("/health")

    assert response.status_code == 503
    assert response.json() == {
        "status": "unavailable",
        "database": "ok",
        "uploads": "unavailable",
    }


def test_cors_preflight_allows_frontend_requests(tmp_path, monkeypatch):
    configure_test_storage(tmp_path, monkeypatch)

    with TestClient(app) as client:
        response = client.options(
            "/api/v1/materials",
            headers={
                "Origin": "http://localhost:5173",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type",
            },
        )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert "POST" in response.headers["access-control-allow-methods"]


def test_cors_origins_parse_exact_http_origins():
    assert parse_cors_origins(
        " https://adaptiq.example.com/ , https://preview.example.com "
    ) == [
        "https://adaptiq.example.com",
        "https://preview.example.com",
    ]


@pytest.mark.parametrize(
    "value",
    ["*", "https://adaptiq.example.com/path", "ftp://adaptiq.example.com"],
)
def test_cors_origins_reject_wildcards_and_non_origins(value):
    with pytest.raises(ValueError, match="ADAPTIQ_CORS_ORIGINS"):
        parse_cors_origins(value)


def test_upload_rejects_file_larger_than_configured_limit(tmp_path, monkeypatch):
    _, upload_dir = configure_test_storage(tmp_path, monkeypatch)
    monkeypatch.setattr("app.api.routes.materials.MAX_UPLOAD_SIZE_BYTES", 4)

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/materials",
            files={"file": ("large.pdf", b"12345", "application/pdf")},
        )

    assert response.status_code == 413
    assert "maximum size of 4 bytes" in response.json()["detail"]
    assert not list(upload_dir.iterdir())


def test_upload_request_with_excessive_content_length_is_rejected_early(
    tmp_path, monkeypatch
):
    configure_test_storage(tmp_path, monkeypatch)
    monkeypatch.setattr("app.main.MAX_UPLOAD_SIZE_BYTES", 1)

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/materials",
            content=b"",
            headers={
                "Content-Length": str(1 + 64 * 1024 + 1),
                "Origin": "http://localhost:5173",
            },
        )

    assert response.status_code == 413
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
