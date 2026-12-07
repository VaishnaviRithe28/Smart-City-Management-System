from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.core.rbac import require_admin
from app.models.user import User
from app.schemas.optimization import (
    OptimizationRunCreateIn,
    OptimizationRunListOut,
    OptimizationRunOut,
)
from app.services import optimization_service


router = APIRouter(prefix="/optimization", tags=["optimization"])


@router.post(
    "/runs",
    response_model=OptimizationRunOut,
    status_code=status.HTTP_201_CREATED,
    summary="Run classical and optional QAOA assignment optimization",
)
def create_run(
    payload: OptimizationRunCreateIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin),
) -> dict:
    return optimization_service.create_run(db, user, payload)


@router.get(
    "/runs",
    response_model=OptimizationRunListOut,
    summary="List optimization runs",
)
def list_runs(
    page: int = Query(default=1, ge=1),
    size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> dict:
    return optimization_service.list_runs(db, page=page, size=size)


@router.get(
    "/runs/{run_id}",
    response_model=OptimizationRunOut,
    summary="Get an optimization run by id",
)
def get_run(
    run_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> dict:
    return optimization_service.get_run(db, run_id)
