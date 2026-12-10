from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, model_validator


PlanStatus = Literal["draft", "active", "completed", "paused"]


class TrainingPlanCreate(BaseModel):
    learner_goal: str = Field(min_length=1, max_length=500)
    hours_per_week: float = Field(gt=0, le=168)
    start_date: date | None = None
    end_date: date | None = None

    @model_validator(mode="after")
    def validate_date_range(self) -> "TrainingPlanCreate":
        if self.start_date and self.end_date and self.start_date > self.end_date:
            raise ValueError("start_date must be on or before end_date")
        return self


class TrainingPlanRead(BaseModel):
    id: str
    learner_goal: str
    hours_per_week: float = Field(gt=0)
    start_date: date | None = None
    end_date: date | None = None
    status: PlanStatus
    created_at: str
    updated_at: str


class ScheduleUpdate(BaseModel):
    hours_per_week: float = Field(gt=0, le=168)


class PlanItemRead(BaseModel):
    id: str
    topic_id: str | None = None
    title: str
    order_index: int = Field(ge=0)
    estimated_hours: float = Field(ge=0)
    prerequisite_item_ids: list[str] = Field(default_factory=list)


class TrainingPlanDetailRead(TrainingPlanRead):
    items: list[PlanItemRead]
