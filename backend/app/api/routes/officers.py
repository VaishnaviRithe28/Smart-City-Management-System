from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.core.errors import AppError
from app.core.rbac import require_admin, require_officer
from app.models.user import User
from app.schemas.officer import (
    OfficerAdminPatchIn,
    OfficerAvailabilityIn,
    OfficerListOut,
    OfficerOut,
)
from app.services import officer_service


router = APIRouter(prefix="/officers", tags=["officers"])


@router.get("", response_model=OfficerListOut, summary="List officers for assignment")
def list_officers(
    department_id: int | None = Query(default=None, ge=1),
    is_available: bool | None = Query(default=None),
    search: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    size: int = Query(default=50, ge=1, le=100),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    return officer_service.list_officers(
        db,
        department_id=department_id,
        is_available=is_available,
        search=search,
        page=page,
        size=size,
    )


@router.get("/me", response_model=OfficerOut, summary="Current officer profile")
def my_officer_profile(
    db: Session = Depends(get_db),
    user: User = Depends(require_officer),
) -> dict:
    officer = officer_service.get_officer_for_user(db, user)
    if officer is None:
        raise AppError(404, "Officer profile not found.")
    counts = officer_service._active_assignment_counts(db, [officer.id])
    return officer_service.serialize_officer(officer, counts.get(officer.id, 0))


@router.patch(
    "/me/availability",
    response_model=OfficerOut,
    summary="Officer toggles their own availability",
)
def set_availability(
    payload: OfficerAvailabilityIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_officer),
) -> dict:
    return officer_service.set_availability(db, user, payload.is_available)


@router.patch(
    "/{officer_id}",
    response_model=OfficerOut,
    summary="Admin updates an officer's availability, capacity, or skills",
)
def update_officer(
    officer_id: int,
    payload: OfficerAdminPatchIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin),
) -> dict:
    return officer_service.update_officer(db, user, officer_id, payload)
