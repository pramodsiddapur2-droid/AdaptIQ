from dataclasses import dataclass
from sqlite3 import Row


@dataclass(frozen=True)
class Material:
    id: str
    filename: str
    file_type: str
    sha256_hash: str
    storage_path: str
    extraction_status: str
    created_at: str
    updated_at: str

    @classmethod
    def from_row(cls, row: Row) -> "Material":
        return cls(**dict(row))


@dataclass(frozen=True)
class ContentChunk:
    id: str
    material_id: str
    chunk_index: int
    section_label: str | None
    page_number: int | None
    extracted_text: str


@dataclass(frozen=True)
class Topic:
    id: str
    name: str
    description: str | None
    is_foundational: bool
    is_production_critical: bool
    confidence: float | None
    rationale: str | None


@dataclass(frozen=True)
class MaterialTopic:
    material_id: str
    topic_id: str


@dataclass(frozen=True)
class TopicPrerequisite:
    topic_id: str
    prerequisite_topic_id: str


@dataclass(frozen=True)
class TrainingPlan:
    id: str
    learner_goal: str
    hours_per_week: float
    start_date: str | None
    end_date: str | None
    status: str
    created_at: str
    updated_at: str


@dataclass(frozen=True)
class PlanItem:
    id: str
    plan_id: str
    topic_id: str | None
    title: str
    order_index: int
    estimated_hours: float


@dataclass(frozen=True)
class PlanItemPrerequisite:
    plan_item_id: str
    prerequisite_item_id: str


@dataclass(frozen=True)
class ProgressEntry:
    id: str
    plan_item_id: str
    status: str
    hours_completed: float
    completed_at: str | None
    notes: str | None
    updated_at: str
