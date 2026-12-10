from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import APIRouter, FastAPI

from app.api.routes.materials import router as materials_router
from app.api.routes.plans import router as plans_router
from app.api.routes.topics import router as topics_router
from app.core.config import DATABASE_PATH
from app.db.database import initialize_database


@asynccontextmanager
async def lifespan(application: FastAPI):
    application.state.database_path = Path(DATABASE_PATH)
    initialize_database(application.state.database_path)
    yield


app = FastAPI(title="AdaptIQ API", version="0.1.0", lifespan=lifespan)
api_router = APIRouter(prefix="/api/v1")
api_router.include_router(materials_router)
api_router.include_router(plans_router)
api_router.include_router(topics_router)
app.include_router(api_router)


@app.get("/health", tags=["health"])
def health_check() -> dict[str, str]:
    return {"status": "ok"}
