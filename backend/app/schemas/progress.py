from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


ProgressStatus = Literal["not_started", "in_progress", "completed"]


class ProgressUpdate(BaseModel):
    status: ProgressStatus
    hours_completed: float = Field(ge=0)
    completed_at: datetime | None = None
    notes: str | None = Field(default=None, max_length=2000)


class ProgressRead(ProgressUpdate):
    id: str
    plan_item_id: str
    updated_at: datetime


class PlanProgressRead(BaseModel):
    plan_id: str
    total_items: int = Field(ge=0)
    completed_items: int = Field(ge=0)
    hours_completed: float = Field(ge=0)
    entries: list[ProgressRead]
