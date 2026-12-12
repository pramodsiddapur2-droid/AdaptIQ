from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, model_validator


ProgressStatus = Literal["not_started", "in_progress", "completed"]


class ProgressUpdate(BaseModel):
    status: ProgressStatus
    hours_completed: float = Field(default=0, ge=0)
    completed_at: datetime | None = None
    notes: str | None = Field(default=None, max_length=2000)

    @model_validator(mode="after")
    def validate_completion(self) -> "ProgressUpdate":
        if self.status == "not_started" and self.hours_completed > 0:
            raise ValueError("not_started activities cannot have completed hours.")
        if self.status != "completed" and self.completed_at is not None:
            raise ValueError("completed_at is only valid for completed activities.")
        return self


class ProgressRead(ProgressUpdate):
    id: str
    plan_item_id: str
    updated_at: datetime


class PlanProgressRead(BaseModel):
    plan_id: str
    total_items: int = Field(ge=0)
    completed_items: int = Field(ge=0)
    completion_percentage: float = Field(ge=0, le=100)
    hours_completed: float = Field(ge=0)
    entries: list[ProgressRead]
