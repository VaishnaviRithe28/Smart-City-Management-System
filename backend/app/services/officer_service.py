"""Officer directory and availability."""

from __future__ import annotations

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.enums import ACTIVE_COMPLAINT_STATUSES
from app.core.errors import AppError
from app.models.complaint import Complaint
from app.models.officer import Officer
from app.models.user import User
from app.schemas.officer import OfficerAdminPatchIn
from app.services.audit_service import record_audit


def _active_assignment_counts(db: Session, officer_ids: list[int]) -> dict[int, int]:
    if not officer_ids:
        return {}
    rows = db.execute(
        select(Complaint.assigned_officer_id, func.count())
        .where(
            Complaint.assigned_officer_id.in_(officer_ids),
            Complaint.status.in_(ACTIVE_COMPLAINT_STATUSES),
        )
        .group_by(Complaint.assigned_officer_id)
    ).all()
    return {officer_id: count for officer_id, count in rows if officer_id is not None}


def serialize_officer(officer: Officer, active_assignments: int = 0) -> dict:
    return {
        "id": officer.id,
        "user_id": officer.user_id,
        "full_name": officer.user.full_name if officer.user else "Officer",
        "email": officer.user.email if officer.user else "",
        "employee_code": officer.employee_code,
        "department_id": officer.department_id,
        "department_name": officer.department.name if officer.department else None,
        "ward_id": officer.ward_id,
        "phone": officer.phone,
        "skills": officer.skills or {},
        "is_available": officer.is_available,
        "max_active_assignments": officer.max_active_assignments,
        "active_assignments": active_assignments,
    }


def list_officers(
    db: Session,
    *,
    department_id: int | None = None,
    is_available: bool | None = None,
    search: str | None = None,
    page: int = 1,
    size: int = 50,
) -> dict:
    query = (
        select(Officer)
        .options(
            selectinload(Officer.user),
            selectinload(Officer.department),
        )
        .join(User, User.id == Officer.user_id)
        .where(User.is_active.is_(True))
    )
    if department_id is not None:
        query = query.where(Officer.department_id == department_id)
    if is_available is not None:
        query = query.where(Officer.is_available.is_(is_available))
    if search:
        pattern = f"%{search.strip().lower()}%"
        query = query.where(
            or_(
                func.lower(User.full_name).like(pattern),
                func.lower(User.email).like(pattern),
                func.lower(Officer.employee_code).like(pattern),
            )
        )

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    officers = list(
        db.scalars(
            query.order_by(User.full_name.asc()).offset((page - 1) * size).limit(size)
        ).all()
    )
    counts = _active_assignment_counts(db, [officer.id for officer in officers])
    return {
        "items": [
            serialize_officer(officer, counts.get(officer.id, 0)) for officer in officers
        ],
        "total": total,
        "page": page,
        "size": size,
    }


def get_officer_for_user(db: Session, user: User) -> Officer | None:
    return db.scalar(
        select(Officer)
        .options(selectinload(Officer.user), selectinload(Officer.department))
        .where(Officer.user_id == user.id)
    )


def set_availability(db: Session, user: User, is_available: bool) -> dict:
    officer = get_officer_for_user(db, user)
    if officer is None:
        raise AppError(404, "Officer profile not found.")
    officer.is_available = is_available
    db.commit()
    db.refresh(officer)
    counts = _active_assignment_counts(db, [officer.id])
    return serialize_officer(officer, counts.get(officer.id, 0))


def update_officer(
    db: Session, actor: User, officer_id: int, payload: OfficerAdminPatchIn
) -> dict:
    officer = db.scalar(
        select(Officer)
        .options(selectinload(Officer.user), selectinload(Officer.department))
        .where(Officer.id == officer_id)
    )
    if officer is None:
        raise AppError(404, "Officer not found.")

    data = payload.model_dump(exclude_unset=True, exclude_none=True)
    if "is_available" in data:
        officer.is_available = bool(data["is_available"])
    if "max_active_assignments" in data:
        officer.max_active_assignments = int(data["max_active_assignments"])
    if "phone" in data:
        officer.phone = data["phone"].strip() or None
    if "skills" in data and isinstance(data["skills"], dict):
        officer.skills = data["skills"]

    record_audit(
        db,
        actor_user_id=actor.id,
        action="officer.update",
        entity_type="officer",
        entity_id=officer.id,
        details={"fields": sorted(data.keys())},
    )
    db.commit()
    db.refresh(officer)
    counts = _active_assignment_counts(db, [officer.id])
    return serialize_officer(officer, counts.get(officer.id, 0))
