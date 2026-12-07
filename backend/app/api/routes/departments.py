from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_active_user, get_db
from app.core.rbac import require_admin
from app.models.department import Department
from app.models.user import User
from app.schemas.officer import (
    DepartmentCreateIn,
    DepartmentDetailOut,
    DepartmentOut,
    DepartmentPatchIn,
)
from app.services import department_service


router = APIRouter(prefix="/departments", tags=["departments"])


@router.get("", response_model=list[DepartmentOut], summary="Active departments")
def list_departments(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_active_user),
) -> list[dict]:
    rows = db.scalars(
        select(Department)
        .where(Department.is_active.is_(True))
        .order_by(Department.name.asc())
    ).all()
    return [
        {
            "id": row.id,
            "name": row.name,
            "code": row.code,
            "description": row.description,
            "is_active": row.is_active,
        }
        for row in rows
    ]


@router.get(
    "/all",
    response_model=list[DepartmentDetailOut],
    summary="All departments, including inactive (admin only)",
)
def list_all_departments(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> list[dict]:
    return department_service.list_all(db)


@router.post(
    "",
    response_model=DepartmentDetailOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create a department (admin only)",
)
def create_department(
    payload: DepartmentCreateIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin),
) -> dict:
    return department_service.create_department(db, user, payload)


@router.patch(
    "/{department_id}",
    response_model=DepartmentDetailOut,
    summary="Update a department (admin only)",
)
def update_department(
    department_id: int,
    payload: DepartmentPatchIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin),
) -> dict:
    return department_service.update_department(db, user, department_id, payload)
