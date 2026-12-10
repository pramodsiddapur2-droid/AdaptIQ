from fastapi import APIRouter, HTTPException, status

from app.schemas.plans import (
    ScheduleUpdate,
    TrainingPlanCreate,
    TrainingPlanDetailRead,
    TrainingPlanRead,
)
from app.schemas.progress import PlanProgressRead, ProgressRead, ProgressUpdate

router = APIRouter(prefix="/plans", tags=["plans", "progress"])
NOT_IMPLEMENTED = "Training-plan and progress behavior is scheduled for a later step"


@router.post(
    "",
    response_model=TrainingPlanRead,
    status_code=status.HTTP_201_CREATED,
    responses={501: {"description": NOT_IMPLEMENTED}},
    summary="Create a personalized training plan",
)
def create_plan(payload: TrainingPlanCreate) -> TrainingPlanRead:
    raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED, detail=NOT_IMPLEMENTED)


@router.get(
    "/{plan_id}",
    response_model=TrainingPlanDetailRead,
    responses={404: {"description": "Training plan not found"}, 501: {"description": NOT_IMPLEMENTED}},
    summary="Get a training plan and its ordered items",
)
def get_plan(plan_id: str) -> TrainingPlanDetailRead:
    raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED, detail=NOT_IMPLEMENTED)


@router.patch(
    "/{plan_id}/schedule",
    response_model=TrainingPlanRead,
    responses={404: {"description": "Training plan not found"}, 501: {"description": NOT_IMPLEMENTED}},
    summary="Adapt the schedule to available weekly hours",
)
def update_schedule(plan_id: str, payload: ScheduleUpdate) -> TrainingPlanRead:
    raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED, detail=NOT_IMPLEMENTED)


@router.patch(
    "/{plan_id}/items/{item_id}/progress",
    response_model=ProgressRead,
    responses={404: {"description": "Plan item not found"}, 501: {"description": NOT_IMPLEMENTED}},
    summary="Update learning progress for a plan item",
)
def update_progress(
    plan_id: str, item_id: str, payload: ProgressUpdate
) -> ProgressRead:
    raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED, detail=NOT_IMPLEMENTED)


@router.get(
    "/{plan_id}/progress",
    response_model=PlanProgressRead,
    responses={404: {"description": "Training plan not found"}, 501: {"description": NOT_IMPLEMENTED}},
    summary="Get progress for a training plan",
)
def get_progress(plan_id: str) -> PlanProgressRead:
    raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED, detail=NOT_IMPLEMENTED)
