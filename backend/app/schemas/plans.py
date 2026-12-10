from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, model_validator


PlanStatus = Literal["draft", "active", "completed", "paused"]
SkillLevel = Literal["beginner", "intermediate", "advanced"]
ActivityType = Literal["learning", "practice", "revision"]


class TrainingPlanCreate(BaseModel):
    learner_goal: str = Field(min_length=1, max_length=500)
    hours_per_week: float | None = Field(default=None, gt=0, le=168)
    available_hours_per_day: float | None = Field(default=None, gt=0, le=24)
    target_duration_days: int | None = Field(default=None, ge=1, le=365)
    learner_skill_level: SkillLevel = "beginner"
    existing_knowledge: list[str] = Field(default_factory=list, max_length=100)
    start_date: date | None = None
    end_date: date | None = None

    @model_validator(mode="after")
    def validate_date_range(self) -> "TrainingPlanCreate":
        if self.hours_per_week is None and self.available_hours_per_day is None:
            raise ValueError(
                "Provide available_hours_per_day or the legacy hours_per_week field."
            )
        if (
            self.hours_per_week is not None
            and self.available_hours_per_day is not None
            and abs(self.hours_per_week - self.available_hours_per_day * 7) > 0.05
        ):
            raise ValueError(
                "hours_per_week must equal available_hours_per_day multiplied by 7."
            )
        self.learner_goal = self.learner_goal.strip()
        if not self.learner_goal:
            raise ValueError("learner_goal must not be blank.")
        if self.start_date and self.end_date and self.start_date > self.end_date:
            raise ValueError("start_date must be on or before end_date")
        if (
            self.start_date
            and self.end_date
            and self.target_duration_days is not None
            and (self.end_date - self.start_date).days + 1 != self.target_duration_days
        ):
            raise ValueError(
                "The date range must match target_duration_days when both are supplied."
            )
        self.existing_knowledge = [
            item.strip() for item in self.existing_knowledge if item.strip()
        ]
        return self


class TrainingPlanRead(BaseModel):
    id: str
    learner_goal: str
    hours_per_week: float = Field(gt=0)
    available_hours_per_day: float = Field(gt=0, le=24)
    target_duration_days: int = Field(ge=1, le=365)
    learner_skill_level: SkillLevel
    existing_knowledge: list[str]
    deferred_topics: list[str]
    generation_method: Literal["rule_based"]
    start_date: date | None = None
    end_date: date | None = None
    status: PlanStatus
    created_at: str
    updated_at: str


class ScheduleUpdate(BaseModel):
    hours_per_week: float | None = Field(default=None, gt=0, le=168)
    available_hours_per_day: float | None = Field(default=None, gt=0, le=24)

    @model_validator(mode="after")
    def validate_availability(self) -> "ScheduleUpdate":
        if self.hours_per_week is None and self.available_hours_per_day is None:
            raise ValueError(
                "Provide available_hours_per_day or the legacy hours_per_week field."
            )
        if (
            self.hours_per_week is not None
            and self.available_hours_per_day is not None
            and abs(self.hours_per_week - self.available_hours_per_day * 7) > 0.05
        ):
            raise ValueError(
                "hours_per_week must equal available_hours_per_day multiplied by 7."
            )
        return self


class PlanItemSessionRead(BaseModel):
    session_index: int = Field(ge=0)
    scheduled_date: date
    scheduled_hours: float = Field(gt=0)


class PlanItemRead(BaseModel):
    id: str
    topic_id: str | None = None
    title: str
    order_index: int = Field(ge=0)
    estimated_hours: float = Field(ge=0)
    activity_type: ActivityType
    learning_objective: str
    practice_activity: str
    revision_activity: str
    priority_score: float = Field(ge=0, le=1)
    priority_rationale: str
    prerequisite_item_ids: list[str] = Field(default_factory=list)
    sessions: list[PlanItemSessionRead] = Field(default_factory=list)


class TrainingPlanDetailRead(TrainingPlanRead):
    items: list[PlanItemRead]


class ScheduleAdaptationRead(TrainingPlanDetailRead):
    schedule_message: str
