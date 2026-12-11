from io import BytesIO
import hashlib

import pymupdf
from docx import Document
from fastapi.testclient import TestClient
from pydantic import ValidationError
import pytest

from app.main import app
from app.schemas.plans import TrainingPlanCreate
from app.services.document_processing import CHUNK_SIZE, split_text_into_chunks


def create_pdf(text: str = "Extracted text from a sample PDF.") -> bytes:
    document = pymupdf.open()
    page = document.new_page()
    if text:
        page.insert_text((72, 72), text)
    content = document.tobytes()
    document.close()
    return content


def create_docx(text: str = "Extracted text from a sample DOCX.") -> bytes:
    document = Document()
    if text:
        document.add_paragraph(text)
    stream = BytesIO()
    document.save(stream)
    return stream.getvalue()


def configure_test_storage(tmp_path, monkeypatch):
    database_path = tmp_path / "test.sqlite3"
    upload_dir = tmp_path / "uploads"
    monkeypatch.setattr("app.api.routes.materials.UPLOAD_DIR", upload_dir)
    monkeypatch.setattr("app.main.DATABASE_PATH", database_path)
    return database_path, upload_dir


def test_upload_pdf_extracts_chunks_detects_duplicate_and_retrieves_document(
    tmp_path, monkeypatch
):
    _, upload_dir = configure_test_storage(tmp_path, monkeypatch)
    content = create_pdf("PDF extraction is stored in SQLite.")

    with TestClient(app) as client:
        first = client.post(
            "/api/v1/materials",
            files={"file": ("lesson.pdf", content, "application/pdf")},
        )
        duplicate = client.post(
            "/api/v1/materials",
            files={"file": ("renamed.pdf", content, "application/pdf")},
        )
        material_id = first.json()["id"]
        details = client.get(f"/api/v1/materials/{material_id}")
        listing = client.get("/api/v1/materials")

    assert first.status_code == 201
    assert first.json()["sha256_hash"] == hashlib.sha256(content).hexdigest()
    assert first.json()["extraction_status"] == "completed"
    assert first.json()["duplicate"] is False
    assert duplicate.status_code == 200
    assert duplicate.json()["duplicate"] is True
    assert duplicate.json()["duplicate_of"] == material_id
    assert details.status_code == 200
    assert len(details.json()["chunks"]) == 1
    assert details.json()["chunks"][0]["page_number"] == 1
    assert "PDF extraction is stored in SQLite." in details.json()["chunks"][0]["extracted_text"]
    assert listing.json()["total"] == 1
    assert len(list(upload_dir.iterdir())) == 1


def test_upload_docx_extracts_text_and_lists_file(tmp_path, monkeypatch):
    _, upload_dir = configure_test_storage(tmp_path, monkeypatch)
    content = create_docx("DOCX paragraphs are extracted.")

    with TestClient(app) as client:
        uploaded = client.post(
            "/api/v1/materials",
            files={
                "file": (
                    "lesson.docx",
                    content,
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                )
            },
        )
        details = client.get(f"/api/v1/materials/{uploaded.json()['id']}")

    assert uploaded.status_code == 201
    assert uploaded.json()["file_type"] == "docx"
    assert uploaded.json()["extraction_status"] == "completed"
    assert details.status_code == 200
    assert "DOCX paragraphs are extracted." in details.json()["chunks"][0]["extracted_text"]
    assert list(upload_dir.glob("*.docx"))


def test_docx_preserves_paragraph_table_order_and_section_labels(
    tmp_path, monkeypatch
):
    configure_test_storage(tmp_path, monkeypatch)
    document = Document()
    document.add_heading("First section", level=1)
    document.add_paragraph("Paragraph before table.")
    table = document.add_table(rows=1, cols=1)
    table.cell(0, 0).text = "Table content."
    document.add_paragraph("Paragraph after table.")
    document.add_heading("Second section", level=1)
    document.add_paragraph("Final paragraph.")
    stream = BytesIO()
    document.save(stream)

    with TestClient(app) as client:
        uploaded = client.post(
            "/api/v1/materials",
            files={
                "file": (
                    "ordered.docx",
                    stream.getvalue(),
                    "application/octet-stream",
                )
            },
        )
        details = client.get(f"/api/v1/materials/{uploaded.json()['id']}")

    assert uploaded.status_code == 201
    chunks = details.json()["chunks"]
    assert [chunk["section_label"] for chunk in chunks] == [
        "First section",
        "Second section",
    ]
    assert [chunk["extracted_text"] for chunk in chunks] == [
        "Paragraph before table.\nTable content.\nParagraph after table.",
        "Final paragraph.",
    ]


def test_heading_only_docx_preserves_heading_as_extractable_text(
    tmp_path, monkeypatch
):
    configure_test_storage(tmp_path, monkeypatch)
    document = Document()
    document.add_heading("Stack", level=1)
    stream = BytesIO()
    document.save(stream)

    with TestClient(app) as client:
        uploaded = client.post(
            "/api/v1/materials",
            files={
                "file": (
                    "heading-only.docx",
                    stream.getvalue(),
                    "application/octet-stream",
                )
            },
        )
        details = client.get(f"/api/v1/materials/{uploaded.json()['id']}")

    assert uploaded.status_code == 201
    assert details.status_code == 200
    assert len(details.json()["chunks"]) == 1
    assert details.json()["chunks"][0]["section_label"] == "Stack"
    assert details.json()["chunks"][0]["extracted_text"] == "Stack"


def test_docx_chunks_long_text(tmp_path, monkeypatch):
    configure_test_storage(tmp_path, monkeypatch)
    content = create_docx("learning " * (CHUNK_SIZE // len("learning ") * 2))

    with TestClient(app) as client:
        uploaded = client.post(
            "/api/v1/materials",
            files={"file": ("long.docx", content, "application/octet-stream")},
        )
        details = client.get(f"/api/v1/materials/{uploaded.json()['id']}")

    assert uploaded.status_code == 201
    chunks = details.json()["chunks"]
    assert len(chunks) > 1
    assert [chunk["chunk_index"] for chunk in chunks] == list(range(len(chunks)))
    assert all(len(chunk["extracted_text"]) <= CHUNK_SIZE for chunk in chunks)


def test_chunker_rejects_invalid_size_and_preserves_short_text():
    assert split_text_into_chunks(" short text ") == ["short text"]
    with pytest.raises(ValueError):
        split_text_into_chunks("text", chunk_size=10, overlap=10)


@pytest.mark.parametrize(
    ("filename", "content"),
    [
        ("empty.pdf", b""),
        ("corrupt.pdf", b"not a PDF file"),
        ("blank.pdf", create_pdf("")),
        ("corrupt.docx", b"not a DOCX file"),
        ("blank.docx", create_docx("")),
    ],
)
def test_upload_rejects_empty_or_unreadable_documents(
    tmp_path, monkeypatch, filename, content
):
    _, upload_dir = configure_test_storage(tmp_path, monkeypatch)

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/materials",
            files={"file": (filename, content, "application/octet-stream")},
        )
        listing = client.get("/api/v1/materials")

    assert response.status_code == 422
    assert listing.json()["total"] == 0
    assert not upload_dir.exists()


def test_upload_rejects_unsupported_file_type(tmp_path, monkeypatch):
    configure_test_storage(tmp_path, monkeypatch)

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/materials",
            files={"file": ("slides.pptx", b"not supported", "application/octet-stream")},
        )

    assert response.status_code == 415


def test_openapi_lists_material_and_plan_contracts(tmp_path, monkeypatch):
    configure_test_storage(tmp_path, monkeypatch)

    with TestClient(app) as client:
        specification = client.get("/openapi.json").json()

    assert "/api/v1/materials" in specification["paths"]
    assert "/api/v1/materials/{material_id}" in specification["paths"]
    assert "/api/v1/plans/{plan_id}/progress" in specification["paths"]
    schedule_endpoint = specification["paths"]["/api/v1/plans/{plan_id}/schedule"]
    assert "patch" in schedule_endpoint
    assert "ScheduleUpdate" in specification["components"]["schemas"]
    assert "ScheduleAdaptationRead" in specification["components"]["schemas"]
    assert "TrainingPlanCreate" in specification["components"]["schemas"]


def test_training_plan_contract_rejects_reversed_dates():
    with pytest.raises(ValidationError):
        TrainingPlanCreate(
            learner_goal="Learn database fundamentals",
            hours_per_week=5,
            start_date="2026-12-20",
            end_date="2026-12-10",
        )
