import logging
import os
import sqlite3
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import APIRouter, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes.materials import router as materials_router
from app.api.routes.plans import router as plans_router
from app.api.routes.topics import router as topics_router
from app.core.config import (
    CORS_ORIGINS,
    DATABASE_PATH,
    MAX_UPLOAD_SIZE_BYTES,
    UPLOAD_DIR,
)
from app.db.database import connect, initialize_database


logger = logging.getLogger(__name__)
MULTIPART_OVERHEAD_BYTES = 64 * 1024


@asynccontextmanager
async def lifespan(application: FastAPI):
    application.state.database_path = Path(DATABASE_PATH)
    application.state.upload_dir = Path(UPLOAD_DIR)
    application.state.upload_dir.mkdir(parents=True, exist_ok=True)
    initialize_database(application.state.database_path)
    yield


app = FastAPI(title="AdaptIQ API", version="0.1.0", lifespan=lifespan)


@app.middleware("http")
async def limit_upload_request_size(request: Request, call_next):
    if request.method == "POST" and request.url.path == "/api/v1/materials":
        content_length = request.headers.get("content-length")
        if content_length is not None:
            try:
                request_size = int(content_length)
            except ValueError:
                return JSONResponse(
                    status_code=400,
                    content={"detail": "Invalid Content-Length header."},
                )

            if request_size < 0:
                return JSONResponse(
                    status_code=400,
                    content={"detail": "Invalid Content-Length header."},
                )
            if request_size > MAX_UPLOAD_SIZE_BYTES + MULTIPART_OVERHEAD_BYTES:
                return JSONResponse(
                    status_code=413,
                    content={
                        "detail": (
                            "Upload exceeds the configured maximum file size of "
                            f"{MAX_UPLOAD_SIZE_BYTES} bytes."
                        )
                    },
                )

    return await call_next(request)


app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["Accept", "Content-Type"],
)

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(materials_router)
api_router.include_router(plans_router)
api_router.include_router(topics_router)
app.include_router(api_router)


@app.get("/health", tags=["health"])
def readiness_check(request: Request) -> JSONResponse:
    database_status = "ok"
    uploads_status = "ok"

    try:
        connection = connect(request.app.state.database_path)
        try:
            connection.execute("SELECT 1 FROM materials LIMIT 1").fetchone()
        finally:
            connection.close()
    except (OSError, sqlite3.Error):
        logger.exception("SQLite readiness check failed")
        database_status = "unavailable"

    upload_dir = request.app.state.upload_dir
    if not upload_dir.is_dir() or not os.access(upload_dir, os.W_OK):
        logger.error("Upload directory is unavailable or not writable")
        uploads_status = "unavailable"

    ready = database_status == "ok" and uploads_status == "ok"
    return JSONResponse(
        status_code=200 if ready else 503,
        content={
            "status": "ok" if ready else "unavailable",
            "database": database_status,
            "uploads": uploads_status,
        },
    )


@app.get("/health/live", tags=["health"])
def liveness_check() -> dict[str, str]:
    return {"status": "ok"}
