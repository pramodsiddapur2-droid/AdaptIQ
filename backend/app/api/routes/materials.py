import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status

from app.core.config import MAX_UPLOAD_SIZE_BYTES, UPLOAD_DIR
from app.db.database import get_connection
from app.models.entities import Material
from app.schemas.materials import (
    ContentChunkRead,
    MaterialDetailRead,
    MaterialListRead,
    MaterialRead,
    MaterialTopicRead,
    MaterialUploadRead,
)
from app.services.document_processing import (
    DocumentProcessingError,
    extract_document,
)
from app.services.materials import calculate_sha256

router = APIRouter(prefix="/materials", tags=["materials"])

ALLOWED_FILE_TYPES = {"pdf", "docx"}
UPLOAD_READ_SIZE = 64 * 1024


def _material_read(material: Material) -> MaterialRead:
    return MaterialRead(
        id=material.id,
        filename=material.filename,
        file_type=material.file_type,
        sha256_hash=material.sha256_hash,
        extraction_status=material.extraction_status,
        created_at=material.created_at,
        updated_at=material.updated_at,
    )


def _read_upload_bytes(file: UploadFile) -> bytes:
    content = bytearray()
    while True:
        part = file.file.read(UPLOAD_READ_SIZE)
        if not part:
            break
        content.extend(part)
        if len(content) > MAX_UPLOAD_SIZE_BYTES:
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail=(
                    "The uploaded file is too large. Maximum size is "
                    f"{MAX_UPLOAD_SIZE_BYTES} bytes."
                ),
            )
    return bytes(content)


@router.post(
    "",
    response_model=MaterialUploadRead,
    status_code=status.HTTP_201_CREATED,
    responses={
        200: {"model": MaterialUploadRead},
        413: {"description": "File exceeds the configured upload size limit"},
        415: {"description": "Unsupported file type"},
        422: {"description": "Empty or unreadable document"},
    },
    summary="Upload a PDF or DOCX learning material",
)
def upload_material(
    response: Response,
    file: UploadFile = File(...),
    connection: sqlite3.Connection = Depends(get_connection),
) -> MaterialUploadRead:
    filename = Path((file.filename or "").replace("\\", "/")).name
    file_type = Path(filename).suffix.lower().lstrip(".")
    if file_type not in ALLOWED_FILE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Only PDF and DOCX files are supported",
        )

    if file.size is not None and file.size > MAX_UPLOAD_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=(
                "File exceeds the configured maximum size of "
                f"{MAX_UPLOAD_SIZE_BYTES} bytes."
            ),
        )

    file_bytes = _read_upload_bytes(file)
    if not file_bytes:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="The uploaded file is empty.",
        )

    file_hash = calculate_sha256(file_bytes)
    existing_row = connection.execute(
        "SELECT * FROM materials WHERE sha256_hash = ?", (file_hash,)
    ).fetchone()
    if existing_row is not None:
        existing = Material.from_row(existing_row)
        response.status_code = status.HTTP_200_OK
        return MaterialUploadRead(
            **_material_read(existing).model_dump(),
            duplicate=True,
            duplicate_of=existing.id,
        )

    try:
        chunks = extract_document(file_type, file_bytes)
    except DocumentProcessingError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(error),
        ) from error

    material_id = str(uuid4())
    now = datetime.now(timezone.utc).isoformat()
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    storage_path = UPLOAD_DIR / f"{material_id}.{file_type}"
    temporary_path = UPLOAD_DIR / f".{material_id}.{file_type}.uploading"

    def cleanup_files() -> None:
        temporary_path.unlink(missing_ok=True)
        storage_path.unlink(missing_ok=True)

    try:
        temporary_path.write_bytes(file_bytes)
        connection.execute(
            """
            INSERT INTO materials
                (id, filename, file_type, sha256_hash, storage_path,
                 extraction_status, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, 'completed', ?, ?)
            """,
            (
                material_id,
                filename,
                file_type,
                file_hash,
                str(storage_path),
                now,
                now,
            ),
        )
        connection.executemany(
            """
            INSERT INTO content_chunks
                (id, material_id, chunk_index, section_label, page_number, extracted_text)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            [
                (
                    str(uuid4()),
                    material_id,
                    chunk.chunk_index,
                    chunk.section_label,
                    chunk.page_number,
                    chunk.extracted_text,
                )
                for chunk in chunks
            ],
        )
        temporary_path.replace(storage_path)
        connection.commit()
    except sqlite3.IntegrityError:
        connection.rollback()
        cleanup_files()
        existing_row = connection.execute(
            "SELECT * FROM materials WHERE sha256_hash = ?", (file_hash,)
        ).fetchone()
        if existing_row is None:
            raise
        existing = Material.from_row(existing_row)
        response.status_code = status.HTTP_200_OK
        return MaterialUploadRead(
            **_material_read(existing).model_dump(),
            duplicate=True,
            duplicate_of=existing.id,
        )
    except sqlite3.Error:
        connection.rollback()
        cleanup_files()
        raise
    except Exception:
        connection.rollback()
        cleanup_files()
        raise

    return MaterialUploadRead(
        id=material_id,
        filename=filename,
        file_type=file_type,
        sha256_hash=file_hash,
        extraction_status="completed",
        created_at=now,
        updated_at=now,
        duplicate=False,
        duplicate_of=None,
    )


@router.get("", response_model=MaterialListRead, summary="List uploaded materials")
def list_materials(
    connection: sqlite3.Connection = Depends(get_connection),
) -> MaterialListRead:
    rows = connection.execute(
        "SELECT * FROM materials ORDER BY created_at DESC"
    ).fetchall()
    items = [_material_read(Material.from_row(row)) for row in rows]
    return MaterialListRead(items=items, total=len(items))


@router.get(
    "/{material_id}",
    response_model=MaterialDetailRead,
    responses={404: {"description": "Material not found"}},
    summary="Get material metadata and extracted content",
)
def get_material(
    material_id: str,
    connection: sqlite3.Connection = Depends(get_connection),
) -> MaterialDetailRead:
    row = connection.execute(
        "SELECT * FROM materials WHERE id = ?", (material_id,)
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Material not found")

    material = Material.from_row(row)
    chunks = connection.execute(
        """
        SELECT id, chunk_index, section_label, page_number, extracted_text
        FROM content_chunks WHERE material_id = ? ORDER BY chunk_index
        """,
        (material_id,),
    ).fetchall()
    topics = connection.execute(
        """
        SELECT t.id, t.name, t.description, t.is_foundational,
               t.is_production_critical, t.confidence, t.rationale
        FROM topics AS t
        JOIN material_topics AS mt ON mt.topic_id = t.id
        WHERE mt.material_id = ? ORDER BY t.name
        """,
        (material_id,),
    ).fetchall()
    base = _material_read(material).model_dump()
    return MaterialDetailRead(
        **base,
        chunks=[ContentChunkRead(**dict(chunk)) for chunk in chunks],
        topics=[MaterialTopicRead(**dict(topic)) for topic in topics],
    )
