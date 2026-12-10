from typing import Literal

from pydantic import BaseModel, Field


TopicCategory = Literal[
    "programming",
    "data",
    "backend",
    "security",
    "testing",
    "operations",
    "infrastructure",
    "general",
]
DifficultyLevel = Literal["beginner", "intermediate", "advanced"]


class TopicRead(BaseModel):
    id: str
    name: str
    description: str | None = None
    category: TopicCategory
    difficulty_level: DifficultyLevel
    is_foundational: bool
    is_production_critical: bool
    confidence: float | None = Field(default=None, ge=0, le=1)
    importance_score: float = Field(ge=0, le=1)
    rationale: str
    source_material_ids: list[str] = Field(default_factory=list)
    source_chunk_ids: list[str] = Field(default_factory=list)


class TopicListRead(BaseModel):
    items: list[TopicRead]
    total: int = Field(ge=0)


class TopicDetailRead(TopicRead):
    prerequisite_topic_ids: list[str] = Field(default_factory=list)
    dependent_topic_ids: list[str] = Field(default_factory=list)


class TopicPrerequisiteRead(BaseModel):
    topic_id: str
    prerequisite_topic_id: str


class TopicPrerequisiteListRead(BaseModel):
    items: list[TopicPrerequisiteRead]
    total: int = Field(ge=0)


class KnowledgeGraphRead(BaseModel):
    nodes: list[TopicRead]
    edges: list[TopicPrerequisiteRead]


class TopicIdentificationRead(BaseModel):
    material_id: str
    method: Literal["rule_based"]
    identified_count: int = Field(ge=0)
    items: list[TopicRead]
