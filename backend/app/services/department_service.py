"""Department directory and admin management."""

from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models.department import Department
from app.models.officer import Officer
from app.models.user import User
from app.schemas.officer import DepartmentCreateIn, DepartmentPatchIn
from app.services.audit_service import record_audit


def _serialize(department: Department, officer_count: int = 0, active_count: int = 0) -> dict:
    return {
        "id": department.id,
        "name": department.name,
        "code": department.code,
        "description": department.description,
        "is_active": department.is_active,
        "officer_count": officer_count,
        "active_officer_count": active_count,
    }


def _counts(db: Session) -> dict[int, tuple[int, int]]:
    rows = db.execute(
        select(
            Officer.department_id,
            func.count(Officer.id),
            func.count(Officer.id).filter(Officer.is_available.is_(True)),
        ).group_by(Officer.department_id)
    ).all()
    return {
        int(department_id): (int(total), int(active))
        for department_id, total, active in rows
    }


def serialize_department(department: Department, counts: tuple[int, int] = (0, 0)) -> dict:
    return _serialize(department, counts[0], counts[1])


def list_all(db: Session) -> list[dict]:
    departments = list(db.scalars(select(Department).order_by(Department.name.asc())).all())
    counts = _counts(db)
    return [serialize_department(item, counts.get(item.id, (0, 0))) for item in departments]


def create_department(db: Session, actor: User, payload: DepartmentCreateIn) -> dict:
    duplicate = db.scalar(
        select(Department).where(
            (Department.name == payload.name.strip())
            | (Department.code == payload.code.strip().upper())
        )
    )
    if duplicate is not None:
        raise AppError(409, "Department name or code is already in use.")

    department = Department(
        name=payload.name.strip(),
        code=payload.code.strip().upper(),
        description=payload.description,
        is_active=payload.is_active,
    )
    db.add(department)
    db.flush()
    record_audit(
        db,
        actor_user_id=actor.id,
        action="department.create",
        entity_type="department",
        entity_id=department.id,
        details={"code": department.code, "name": department.name},
    )
    db.commit()
    db.refresh(department)
    return serialize_department(department)


def update_department(
    db: Session, actor: User, department_id: int, payload: DepartmentPatchIn
) -> dict:
    department = db.get(Department, department_id)
    if department is None:
        raise AppError(404, "Department not found.")

    data = payload.model_dump(exclude_unset=True, exclude_none=True)
    if "name" in data:
        name = data["name"].strip()
        duplicate = db.scalar(
            select(Department).where(Department.name == name, Department.id != department.id)
        )
        if duplicate is not None:
            raise AppError(409, "Department name is already in use.")
        department.name = name
    if "description" in data:
        department.description = data["description"]
    if "is_active" in data:
        department.is_active = bool(data["is_active"])

    record_audit(
        db,
        actor_user_id=actor.id,
        action="department.update",
        entity_type="department",
        entity_id=department.id,
        details={"fields": sorted(data.keys())},
    )
    db.commit()
    db.refresh(department)
    counts = _counts(db)
    return serialize_department(department, counts.get(department.id, (0, 0)))
