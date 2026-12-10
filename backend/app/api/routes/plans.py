import sqlite3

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
PROGRESS_NOT_IMPLEMENTED = "Progress writing and reporting are not implemented yet"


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
        501: {"description": PROGRESS_NOT_IMPLEMENTED},
    },
    summary="Update learning progress for a plan item",
)
def update_progress(
    plan_id: str, item_id: str, payload: ProgressUpdate
) -> ProgressRead:
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail=PROGRESS_NOT_IMPLEMENTED,
    )


@router.get(
    "/{plan_id}/progress",
    response_model=PlanProgressRead,
    responses={
        404: {"description": "Training plan not found"},
        501: {"description": PROGRESS_NOT_IMPLEMENTED},
    },
    summary="Get progress for a training plan",
)
def get_progress(plan_id: str) -> PlanProgressRead:
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail=PROGRESS_NOT_IMPLEMENTED,
    )
