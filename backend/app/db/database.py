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

CREATE TABLE IF NOT EXISTS topic_chunks (
    topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
    chunk_id TEXT NOT NULL REFERENCES content_chunks(id) ON DELETE CASCADE,
    PRIMARY KEY (topic_id, chunk_id)
);

CREATE TABLE IF NOT EXISTS topic_prerequisites (
    topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
    prerequisite_topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
    PRIMARY KEY (topic_id, prerequisite_topic_id),
    CHECK (topic_id != prerequisite_topic_id)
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

CREATE TABLE IF NOT EXISTS plan_item_sessions (
    id TEXT PRIMARY KEY,
    plan_item_id TEXT NOT NULL REFERENCES plan_items(id) ON DELETE CASCADE,
    session_index INTEGER NOT NULL CHECK (session_index >= 0),
    scheduled_date TEXT NOT NULL,
    scheduled_hours REAL NOT NULL CHECK (scheduled_hours > 0),
    UNIQUE (plan_item_id, session_index)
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

CREATE INDEX IF NOT EXISTS idx_topic_chunks_chunk_id ON topic_chunks(chunk_id);
CREATE INDEX IF NOT EXISTS idx_topic_prerequisites_prerequisite
    ON topic_prerequisites(prerequisite_topic_id);
"""


def connect(database_path: Path = DATABASE_PATH) -> sqlite3.Connection:
    database_path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(database_path, check_same_thread=False)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def initialize_database(database_path: Path = DATABASE_PATH) -> None:
    connection = connect(database_path)
    try:
        connection.executescript(SCHEMA)
        _apply_additive_migrations(connection)
        connection.commit()
    finally:
        connection.close()


def _apply_additive_migrations(connection: sqlite3.Connection) -> None:
    topic_additions = {
        "category": "TEXT NOT NULL DEFAULT 'general'",
        "difficulty_level": "TEXT NOT NULL DEFAULT 'intermediate'",
        "importance_score": "REAL NOT NULL DEFAULT 0.5",
    }
    plan_additions = {
        "learner_skill_level": "TEXT NOT NULL DEFAULT 'beginner'",
        "available_hours_per_day": "REAL NOT NULL DEFAULT 1.0",
        "target_duration_days": "INTEGER NOT NULL DEFAULT 28",
        "existing_knowledge_json": "TEXT NOT NULL DEFAULT '[]'",
        "deferred_topics_json": "TEXT NOT NULL DEFAULT '[]'",
        "generation_method": "TEXT NOT NULL DEFAULT 'rule_based'",
    }
    plan_item_additions = {
        "activity_type": "TEXT NOT NULL DEFAULT 'learning'",
        "learning_objective": "TEXT NOT NULL DEFAULT ''",
        "practice_activity": "TEXT NOT NULL DEFAULT ''",
        "revision_activity": "TEXT NOT NULL DEFAULT ''",
        "priority_score": "REAL NOT NULL DEFAULT 0.5",
        "priority_rationale": "TEXT NOT NULL DEFAULT ''",
    }
    _add_missing_columns(connection, "topics", topic_additions)
    added_plan_columns = _add_missing_columns(
        connection, "training_plans", plan_additions
    )
    if "available_hours_per_day" in added_plan_columns:
        connection.execute(
            "UPDATE training_plans SET available_hours_per_day = hours_per_week / 7.0"
        )
    _add_missing_columns(connection, "plan_items", plan_item_additions)


def _add_missing_columns(
    connection: sqlite3.Connection, table: str, additions: dict[str, str]
) -> set[str]:
    existing_columns = {
        row["name"]
        for row in connection.execute(f"PRAGMA table_info({table})").fetchall()
    }
    added_columns: set[str] = set()
    for column, definition in additions.items():
        if column not in existing_columns:
            connection.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")
            added_columns.add(column)
    return added_columns


def get_connection(request: Request) -> Generator[sqlite3.Connection, None, None]:
    connection = connect(request.app.state.database_path)
    try:
        yield connection
    finally:
        connection.close()
