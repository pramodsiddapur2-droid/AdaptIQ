from typing import Literal

from pydantic import BaseModel, Field


FileType = Literal["pdf", "docx"]
ExtractionStatus = Literal["queued", "processing", "completed", "failed"]


class ContentChunkRead(BaseModel):
    id: str
    chunk_index: int = Field(ge=0)
    section_label: str | None = None
    page_number: int | None = Field(default=None, gt=0)
    extracted_text: str


class MaterialTopicRead(BaseModel):
    id: str
    name: str
    description: str | None = None
    is_foundational: bool
    is_production_critical: bool
    confidence: float | None = Field(default=None, ge=0, le=1)
    rationale: str | None = None


class MaterialRead(BaseModel):
    id: str
    filename: str
    file_type: FileType
    sha256_hash: str = Field(pattern=r"^[a-f0-9]{64}$")
    extraction_status: ExtractionStatus
    created_at: str
    updated_at: str


class MaterialUploadRead(MaterialRead):
    duplicate: bool
    duplicate_of: str | None = None


class MaterialDetailRead(MaterialRead):
    chunks: list[ContentChunkRead]
    topics: list[MaterialTopicRead]


class MaterialListRead(BaseModel):
    items: list[MaterialRead]
    total: int = Field(ge=0)
