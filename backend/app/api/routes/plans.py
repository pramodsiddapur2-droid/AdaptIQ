import sqlite3
from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, status

from app.db.database import get_connection
from app.schemas.plans import (
    ScheduleAdaptationRead,
    ScheduleUpdate,
    TrainingPlanCreate,
    TrainingPlanDetailRead,
)
from app.schemas.progress import PlanProgressRead, ProgressRead, ProgressUpdate
from app.services.plan_generation import (
    InsufficientStudyTimeError,
    PlanGenerationError,
    generate_training_plan,
    get_training_plan,
)
from app.services.prerequisites import PrerequisiteCycleError
from app.services.scheduling import (
    TrainingPlanNotFoundError,
    adapt_training_schedule,
)

router = APIRouter(prefix="/plans", tags=["plans", "progress"])


@router.post(
    "",
    response_model=TrainingPlanDetailRead,
    status_code=status.HTTP_201_CREATED,
    responses={
        409: {"description": "Topic prerequisite graph contains a cycle"},
        422: {"description": "No topics or insufficient available study time"},
    },
    summary="Create a rule-based personalized training plan",
)
def create_plan(
    payload: TrainingPlanCreate,
    connection: sqlite3.Connection = Depends(get_connection),
) -> TrainingPlanDetailRead:
    try:
        plan = generate_training_plan(connection, payload)
    except InsufficientStudyTimeError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(error),
        ) from error
    except PrerequisiteCycleError as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(error),
        ) from error
    except PlanGenerationError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(error),
        ) from error
    return TrainingPlanDetailRead(**plan)


@router.get(
    "/{plan_id}",
    response_model=TrainingPlanDetailRead,
    responses={404: {"description": "Training plan not found"}},
    summary="Get a training plan and its ordered items",
)
def get_plan(
    plan_id: str,
    connection: sqlite3.Connection = Depends(get_connection),
) -> TrainingPlanDetailRead:
    plan = get_training_plan(connection, plan_id)
    if plan is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Training plan not found")
    return TrainingPlanDetailRead(**plan)


@router.patch(
    "/{plan_id}/schedule",
    response_model=ScheduleAdaptationRead,
    responses={
        404: {"description": "Training plan not found"},
        409: {"description": "Plan item prerequisite graph contains a cycle"},
        422: {"description": "Insufficient remaining study time"},
    },
    summary="Adapt the schedule to available daily study hours",
)
def update_schedule(
    plan_id: str,
    payload: ScheduleUpdate,
    connection: sqlite3.Connection = Depends(get_connection),
) -> ScheduleAdaptationRead:
    try:
        plan, message = adapt_training_schedule(connection, plan_id, payload)
    except TrainingPlanNotFoundError as error:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Training plan not found",
        ) from error
    except InsufficientStudyTimeError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(error),
        ) from error
    except PrerequisiteCycleError as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(error),
        ) from error
    return ScheduleAdaptationRead(**plan, schedule_message=message)


@router.patch(
    "/{plan_id}/items/{item_id}/progress",
    response_model=ProgressRead,
    responses={
        404: {"description": "Plan item not found"},
        422: {"description": "Progress values are invalid"},
    },
    summary="Update learning progress for a plan item",
)
def update_progress(
    plan_id: str,
    item_id: str,
    payload: ProgressUpdate,
    connection: sqlite3.Connection = Depends(get_connection),
) -> ProgressRead:
    item = connection.execute(
        """
        SELECT id, estimated_hours
        FROM plan_items
        WHERE id = ? AND plan_id = ?
        """,
        (item_id, plan_id),
    ).fetchone()
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Plan item not found",
        )
    if payload.hours_completed > item["estimated_hours"]:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="hours_completed cannot exceed the activity's estimated hours.",
        )

    now = datetime.now(timezone.utc)
    completed_at = payload.completed_at
    if payload.status == "completed" and completed_at is None:
        completed_at = now
    updated_at = now.isoformat()
    completed_at_value = completed_at.isoformat() if completed_at else None
    existing = connection.execute(
        """
        SELECT id FROM progress_entries
        WHERE plan_item_id = ?
        ORDER BY updated_at DESC, rowid DESC
        LIMIT 1
        """,
        (item_id,),
    ).fetchone()
    progress_id = existing["id"] if existing else str(uuid4())

    with connection:
        if existing:
            connection.execute(
                """
                UPDATE progress_entries
                SET status = ?, hours_completed = ?, completed_at = ?,
                    notes = ?, updated_at = ?
                WHERE id = ?
                """,
                (
                    payload.status,
                    payload.hours_completed,
                    completed_at_value,
                    payload.notes,
                    updated_at,
                    progress_id,
                ),
            )
        else:
            connection.execute(
                """
                INSERT INTO progress_entries
                    (id, plan_item_id, status, hours_completed,
                     completed_at, notes, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    progress_id,
                    item_id,
                    payload.status,
                    payload.hours_completed,
                    completed_at_value,
                    payload.notes,
                    updated_at,
                ),
            )

    row = connection.execute(
        "SELECT * FROM progress_entries WHERE id = ?", (progress_id,)
    ).fetchone()
    return ProgressRead(**dict(row))


@router.get(
    "/{plan_id}/progress",
    response_model=PlanProgressRead,
    responses={404: {"description": "Training plan not found"}},
    summary="Get progress for a training plan",
)
def get_progress(
    plan_id: str,
    connection: sqlite3.Connection = Depends(get_connection),
) -> PlanProgressRead:
    plan = connection.execute(
        "SELECT id FROM training_plans WHERE id = ?", (plan_id,)
    ).fetchone()
    if plan is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Training plan not found",
        )

    total_items = connection.execute(
        "SELECT COUNT(*) AS count FROM plan_items WHERE plan_id = ?",
        (plan_id,),
    ).fetchone()["count"]
    rows = connection.execute(
        """
        SELECT progress_entries.*
        FROM progress_entries
        JOIN plan_items ON plan_items.id = progress_entries.plan_item_id
        WHERE plan_items.plan_id = ?
          AND progress_entries.id = (
              SELECT latest.id
              FROM progress_entries AS latest
              WHERE latest.plan_item_id = progress_entries.plan_item_id
              ORDER BY latest.updated_at DESC, latest.rowid DESC
              LIMIT 1
          )
        ORDER BY plan_items.order_index
        """,
        (plan_id,),
    ).fetchall()
    entries = [ProgressRead(**dict(row)) for row in rows]
    completed_items = sum(entry.status == "completed" for entry in entries)
    completion_percentage = (
        round(completed_items / total_items * 100, 2) if total_items else 0
    )
    return PlanProgressRead(
        plan_id=plan_id,
        total_items=total_items,
        completed_items=completed_items,
        completion_percentage=completion_percentage,
        hours_completed=sum(entry.hours_completed for entry in entries),
        entries=entries,
    )
