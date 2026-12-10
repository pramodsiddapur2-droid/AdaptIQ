import sqlite3
from collections.abc import Generator
from pathlib import Path

from fastapi import Request

from app.core.config import DATABASE_PATH


SCHEMA = """
CREATE TABLE IF NOT EXISTS materials (
    id TEXT PRIMARY KEY,
    filename TEXT NOT NULL,
    file_type TEXT NOT NULL CHECK (file_type IN ('pdf', 'docx')),
    sha256_hash TEXT NOT NULL UNIQUE,
    storage_path TEXT NOT NULL,
    extraction_status TEXT NOT NULL DEFAULT 'queued'
        CHECK (extraction_status IN ('queued', 'processing', 'completed', 'failed')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS content_chunks (
    id TEXT PRIMARY KEY,
    material_id TEXT NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL CHECK (chunk_index >= 0),
    section_label TEXT,
    page_number INTEGER CHECK (page_number IS NULL OR page_number > 0),
    extracted_text TEXT NOT NULL,
    UNIQUE (material_id, chunk_index)
);

CREATE TABLE IF NOT EXISTS topics (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    is_foundational INTEGER NOT NULL DEFAULT 0 CHECK (is_foundational IN (0, 1)),
    is_production_critical INTEGER NOT NULL DEFAULT 0
        CHECK (is_production_critical IN (0, 1)),
    confidence REAL CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
    rationale TEXT
);

CREATE TABLE IF NOT EXISTS material_topics (
    material_id TEXT NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
    topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
    PRIMARY KEY (material_id, topic_id)
);

CREATE TABLE IF NOT EXISTS training_plans (
    id TEXT PRIMARY KEY,
    learner_goal TEXT NOT NULL,
    hours_per_week REAL NOT NULL CHECK (hours_per_week > 0),
    start_date TEXT,
    end_date TEXT,
    status TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'active', 'completed', 'paused')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    CHECK (start_date IS NULL OR end_date IS NULL OR start_date <= end_date)
);

CREATE TABLE IF NOT EXISTS plan_items (
    id TEXT PRIMARY KEY,
    plan_id TEXT NOT NULL REFERENCES training_plans(id) ON DELETE CASCADE,
    topic_id TEXT REFERENCES topics(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    order_index INTEGER NOT NULL CHECK (order_index >= 0),
    estimated_hours REAL NOT NULL CHECK (estimated_hours >= 0),
    UNIQUE (plan_id, order_index)
);

CREATE TABLE IF NOT EXISTS plan_item_prerequisites (
    plan_item_id TEXT NOT NULL REFERENCES plan_items(id) ON DELETE CASCADE,
    prerequisite_item_id TEXT NOT NULL REFERENCES plan_items(id) ON DELETE CASCADE,
    PRIMARY KEY (plan_item_id, prerequisite_item_id),
    CHECK (plan_item_id != prerequisite_item_id)
);

CREATE TABLE IF NOT EXISTS progress_entries (
    id TEXT PRIMARY KEY,
    plan_item_id TEXT NOT NULL REFERENCES plan_items(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'not_started'
        CHECK (status IN ('not_started', 'in_progress', 'completed')),
    hours_completed REAL NOT NULL DEFAULT 0 CHECK (hours_completed >= 0),
    completed_at TEXT,
    notes TEXT,
    updated_at TEXT NOT NULL
);
"""


def connect(database_path: Path = DATABASE_PATH) -> sqlite3.Connection:
    database_path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(database_path)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def initialize_database(database_path: Path = DATABASE_PATH) -> None:
    connection = connect(database_path)
    try:
        connection.executescript(SCHEMA)
    finally:
        connection.close()


def get_connection(request: Request) -> Generator[sqlite3.Connection, None, None]:
    connection = connect(request.app.state.database_path)
    try:
        yield connection
    finally:
        connection.close()
