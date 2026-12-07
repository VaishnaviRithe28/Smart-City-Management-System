"""Shared complaint workflow service.

Every civic module (street lights, gardens, parking, safety reports) uses this
same workflow. Role scoping is enforced here rather than in the route layer so
that any future caller inherits the same authorisation rules.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from uuid import uuid4

from geoalchemy2.shape import from_shape, to_shape
from shapely.geometry import Point
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.ai.classifier import classify_complaint
from app.ai.priority import calculate_priority
from app.ai.vision import analyze_complaint_image
from app.core.enums import (
    ACTIVE_COMPLAINT_STATUSES,
    ComplaintStatus,
    Priority,
    ServiceType,
)
from app.core.errors import AppError
from app.models.citizen import Citizen
from app.models.complaint import (
    AIPrediction,
    Assignment,
    Complaint,
    ComplaintCategory,
    ComplaintImage,
    ComplaintStatusHistory,
    CompletionEvidence,
    Notification,
)
from app.models.officer import Officer
from app.models.user import User
from app.models.ward import Ward
from app.schemas.auth import UserRole
from app.schemas.complaint import (
    ComplaintAssignIn,
    ComplaintCreateIn,
    ComplaintStatusUpdateIn,
)
from app.services.audit_service import record_audit
from app.services.notification_service import create_notification
from app.services.storage_service import storage


# Statuses an officer may set through the generic status endpoint.
OFFICER_TARGET_STATUSES = {
    ComplaintStatus.ACCEPTED.value,
    ComplaintStatus.IN_PROGRESS.value,
    ComplaintStatus.VERIFICATION_PENDING.value,
    ComplaintStatus.REJECTED.value,
}

# Allowed transitions. Citizens cannot change status directly.
STATUS_TRANSITIONS: dict[str, set[str]] = {
    ComplaintStatus.SUBMITTED.value: {
        ComplaintStatus.AI_PROCESSING.value,
        ComplaintStatus.PENDING_ASSIGNMENT.value,
    },
    ComplaintStatus.AI_PROCESSING.value: {ComplaintStatus.PENDING_ASSIGNMENT.value},
    ComplaintStatus.PENDING_ASSIGNMENT.value: {
        ComplaintStatus.ASSIGNED.value,
        ComplaintStatus.REJECTED.value,
        ComplaintStatus.ESCALATED.value,
    },
    ComplaintStatus.ASSIGNED.value: {
        ComplaintStatus.ACCEPTED.value,
        ComplaintStatus.REJECTED.value,
        ComplaintStatus.PENDING_ASSIGNMENT.value,
        ComplaintStatus.ESCALATED.value,
    },
    ComplaintStatus.ACCEPTED.value: {
        ComplaintStatus.IN_PROGRESS.value,
        ComplaintStatus.REJECTED.value,
        ComplaintStatus.ESCALATED.value,
    },
    ComplaintStatus.IN_PROGRESS.value: {
        ComplaintStatus.VERIFICATION_PENDING.value,
        ComplaintStatus.RESOLVED.value,
        ComplaintStatus.ESCALATED.value,
    },
    ComplaintStatus.VERIFICATION_PENDING.value: {
        ComplaintStatus.RESOLVED.value,
        ComplaintStatus.CLOSED.value,
        ComplaintStatus.IN_PROGRESS.value,
        ComplaintStatus.ESCALATED.value,
    },
    ComplaintStatus.RESOLVED.value: {
        ComplaintStatus.CLOSED.value,
        ComplaintStatus.VERIFICATION_PENDING.value,
        ComplaintStatus.ESCALATED.value,
    },
    ComplaintStatus.ESCALATED.value: {
        ComplaintStatus.ASSIGNED.value,
        ComplaintStatus.PENDING_ASSIGNMENT.value,
        ComplaintStatus.IN_PROGRESS.value,
        ComplaintStatus.VERIFICATION_PENDING.value,
        ComplaintStatus.CLOSED.value,
    },
    ComplaintStatus.REJECTED.value: {
        ComplaintStatus.PENDING_ASSIGNMENT.value,
        ComplaintStatus.CLOSED.value,
    },
    ComplaintStatus.CLOSED.value: set(),
}

_USER_SUMMARY = (
    (ComplaintStatus.SUBMITTED.value, ComplaintStatus.AI_PROCESSING.value),
    (ComplaintStatus.PENDING_ASSIGNMENT.value, ComplaintStatus.ASSIGNED.value),
    (
        ComplaintStatus.ACCEPTED.value,
        ComplaintStatus.IN_PROGRESS.value,
        ComplaintStatus.VERIFICATION_PENDING.value,
    ),
    (ComplaintStatus.RESOLVED.value, ComplaintStatus.CLOSED.value),
)


# ---------------------------------------------------------------------------
# Relationships / serialisation
# ---------------------------------------------------------------------------

def _load_options() -> tuple:
    return (
        selectinload(Complaint.category),
        selectinload(Complaint.department),
        selectinload(Complaint.images),
        selectinload(Complaint.status_history).selectinload(
            ComplaintStatusHistory.actor
        ),
        selectinload(Complaint.ai_predictions),
        selectinload(Complaint.assigned_officer).selectinload(Officer.user),
        selectinload(Complaint.assigned_officer).selectinload(Officer.department),
        selectinload(Complaint.citizen).selectinload(Citizen.user),
    )


def _base_complaint_query():
    return select(Complaint).options(*_load_options())


def _lat_lon(complaint: Complaint) -> tuple[float | None, float | None]:
    if complaint.location is None:
        return None, None
    try:
        point = to_shape(complaint.location)
    except Exception:  # pragma: no cover - defensive against bad geometry
        return None, None
    return float(point.y), float(point.x)


def _is_overdue(complaint: Complaint) -> bool:
    if complaint.sla_deadline is None:
        return False
    if complaint.status not in ACTIVE_COMPLAINT_STATUSES:
        return False
    deadline = complaint.sla_deadline
    if deadline.tzinfo is None:
        deadline = deadline.replace(tzinfo=timezone.utc)
    return deadline < datetime.now(timezone.utc)


def _image_url(complaint_id: int, image_id: int) -> str:
    return f"/api/complaints/{complaint_id}/images/{image_id}"


def serialize_complaint(complaint: Complaint, *, include_history: bool = True) -> dict:
    latitude, longitude = _lat_lon(complaint)

    category = None
    if complaint.category is not None:
        category = {
            "id": complaint.category.id,
            "code": complaint.category.code,
            "name": complaint.category.name,
            "service_type": complaint.category.service_type,
            "description": complaint.category.description,
            "default_severity": complaint.category.default_severity,
            "sla_hours": complaint.category.sla_hours,
        }

    officer = None
    if complaint.assigned_officer is not None:
        officer_obj = complaint.assigned_officer
        officer = {
            "id": officer_obj.id,
            "user_id": officer_obj.user_id,
            "full_name": officer_obj.user.full_name if officer_obj.user else "Officer",
            "employee_code": officer_obj.employee_code,
            "department_id": officer_obj.department_id,
            "department_name": (
                officer_obj.department.name if officer_obj.department else None
            ),
        }

    images = [
        {
            "id": image.id,
            "kind": image.kind,
            "original_name": image.original_name,
            "content_type": image.content_type,
            "size_bytes": image.size_bytes,
            "url": _image_url(complaint.id, image.id),
        }
        for image in complaint.images
    ]

    history: list[dict] = []
    if include_history:
        history = [
            {
                "id": row.id,
                "from_status": row.from_status,
                "to_status": row.to_status,
                "note": row.note,
                "actor_name": row.actor.full_name if row.actor else None,
                "created_at": row.created_at,
            }
            for row in complaint.status_history
        ]

    prediction = None
    if complaint.ai_predictions:
        latest = complaint.ai_predictions[-1]
        prediction = {
            "id": latest.id,
            "provider": latest.provider,
            "model_name": latest.model_name,
            "predicted_category": latest.predicted_category,
            "predicted_issue_type": latest.predicted_issue_type,
            "severity": latest.severity,
            "suggested_priority": latest.suggested_priority,
            "confidence": latest.confidence,
            "explanation": latest.explanation,
            "created_at": latest.created_at,
        }

    citizen_name = None
    citizen_email = None
    if complaint.citizen is not None and complaint.citizen.user is not None:
        citizen_name = complaint.citizen.user.full_name
        citizen_email = complaint.citizen.user.email

    return {
        "id": complaint.id,
        "public_id": complaint.public_id,
        "service_type": complaint.service_type,
        "category_id": complaint.category_id,
        "department_id": complaint.department_id,
        "department_name": (
            complaint.department.name if complaint.department is not None else None
        ),
        "ward_id": complaint.ward_id,
        "issue_type": complaint.issue_type,
        "title": complaint.title,
        "description": complaint.description,
        "address": complaint.address,
        "latitude": latitude,
        "longitude": longitude,
        "status": complaint.status,
        "priority": complaint.priority,
        "priority_score": complaint.priority_score,
        "severity": complaint.severity,
        "sla_deadline": complaint.sla_deadline,
        "is_overdue": _is_overdue(complaint),
        "created_at": complaint.created_at,
        "updated_at": complaint.updated_at,
        "resolved_at": complaint.resolved_at,
        "closed_at": complaint.closed_at,
        "resolution_notes": complaint.resolution_notes,
        "ai_summary": complaint.ai_summary,
        "citizen_name": citizen_name,
        "citizen_email": citizen_email,
        "category": category,
        "assigned_officer": officer,
        "images": images,
        "status_history": history,
        "ai_prediction": prediction,
    }


# ---------------------------------------------------------------------------
# Profiles and authorisation
# ---------------------------------------------------------------------------

def get_citizen_profile(db: Session, user: User) -> Citizen | None:
    return db.scalar(select(Citizen).where(Citizen.user_id == user.id))


def get_officer_profile(db: Session, user: User) -> Officer | None:
    return db.scalar(select(Officer).where(Officer.user_id == user.id))


def _scope_conditions(db: Session, user: User) -> list:
    if user.role == UserRole.ADMIN.value:
        return []
    if user.role == UserRole.CITIZEN.value:
        citizen = get_citizen_profile(db, user)
        if citizen is None:
            return [Complaint.id < 0]
        return [Complaint.citizen_id == citizen.id]
    if user.role == UserRole.OFFICER.value:
        officer = get_officer_profile(db, user)
        if officer is None:
            return [Complaint.id < 0]
        return [Complaint.assigned_officer_id == officer.id]
    return [Complaint.id < 0]


def _can_view(db: Session, user: User, complaint: Complaint) -> bool:
    if user.role == UserRole.ADMIN.value:
        return True
    if user.role == UserRole.CITIZEN.value:
        citizen = get_citizen_profile(db, user)
        return citizen is not None and complaint.citizen_id == citizen.id
    if user.role == UserRole.OFFICER.value:
        officer = get_officer_profile(db, user)
        return officer is not None and complaint.assigned_officer_id == officer.id
    return False


def _fetch_visible_complaint(db: Session, user: User, complaint_id: int) -> Complaint:
    complaint = db.scalar(
        _base_complaint_query().where(Complaint.id == complaint_id)
    )
    if complaint is None:
        raise AppError(404, "Complaint not found.")
    if not _can_view(db, user, complaint):
        raise AppError(403, "You do not have permission to view this complaint.")
    return complaint


def _fetch_manageable_complaint(
    db: Session, user: User, complaint_id: int
) -> Complaint:
    complaint = _fetch_visible_complaint(db, user, complaint_id)
    if user.role == UserRole.ADMIN.value:
        return complaint
    if user.role == UserRole.OFFICER.value:
        officer = get_officer_profile(db, user)
        if officer is not None and complaint.assigned_officer_id == officer.id:
            return complaint
    raise AppError(403, "You do not have permission to update this complaint.")


def _notify_admins(db: Session, title: str, message: str, link: str) -> None:
    admin_ids = db.scalars(
        select(User.id).where(
            User.role == UserRole.ADMIN.value,
            User.is_active.is_(True),
        )
    ).all()
    for admin_id in admin_ids:
        create_notification(
            db,
            user_id=admin_id,
            title=title,
            message=message,
            category="workflow",
            link=link,
        )


def _generate_public_id(db: Session) -> str:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d")
    for _ in range(8):
        candidate = f"CMP-{stamp}-{uuid4().hex[:6].upper()}"
        exists = db.scalar(
            select(Complaint.id).where(Complaint.public_id == candidate)
        )
        if exists is None:
            return candidate
    raise AppError(500, "Could not generate a unique complaint reference.")


def _add_history(
    db: Session,
    complaint: Complaint,
    *,
    from_status: str | None,
    to_status: str,
    note: str | None,
    actor_user_id: int | None,
) -> None:
    db.add(
        ComplaintStatusHistory(
            complaint_id=complaint.id,
            from_status=from_status,
            to_status=to_status,
            note=note,
            actor_user_id=actor_user_id,
        )
    )


def _store_images(
    db: Session,
    complaint: Complaint,
    user: User,
    images: list[dict],
    *,
    folder: str,
    kind: str,
) -> list[ComplaintImage]:
    saved: list[ComplaintImage] = []
    for item in images:
        relative_path = storage.save(
            item["data"],
            item["filename"],
            item.get("content_type"),
            folder,
        )
        image = ComplaintImage(
            complaint_id=complaint.id,
            storage_path=relative_path,
            original_name=item["filename"][:255],
            content_type=item.get("content_type") or "image/jpeg",
            size_bytes=len(item["data"]),
            kind=kind,
            uploaded_by_user_id=user.id,
        )
        db.add(image)
        saved.append(image)
    db.flush()
    return saved


# ---------------------------------------------------------------------------
# Create
# ---------------------------------------------------------------------------

def create_complaint(
    db: Session,
    user: User,
    payload: ComplaintCreateIn,
    images: list[dict] | None = None,
) -> dict:
    if user.role == UserRole.OFFICER.value:
        raise AppError(403, "Officers cannot submit citizen complaints.")

    images = images or []
    citizen = get_citizen_profile(db, user)
    if user.role == UserRole.CITIZEN.value and citizen is None:
        citizen = Citizen(user_id=user.id)
        db.add(citizen)
        db.flush()

    service_type = payload.service_type.value
    vision = None
    if images:
        try:
            vision = analyze_complaint_image(images[0]["data"])
        except Exception:
            # Vision is an enhancement; never block a complaint on it.
            vision = None

    classification = classify_complaint(
        service_type=service_type,
        description=payload.description,
        issue_type=payload.issue_type,
        has_image=bool(images),
        vision=vision,
    )

    category = db.scalar(
        select(ComplaintCategory).where(
            ComplaintCategory.code == classification["category_code"]
        )
    )
    if category is None:
        category = db.scalar(
            select(ComplaintCategory).where(ComplaintCategory.code == "GN-OTHER")
        )
    if category is None:
        raise AppError(
            500,
            "Complaint categories are not configured. Run the seed command first.",
        )

    location = None
    point_wkt = None
    if payload.latitude is not None and payload.longitude is not None:
        location = from_shape(Point(payload.longitude, payload.latitude), srid=4326)
        point_wkt = f"SRID=4326;POINT({payload.longitude} {payload.latitude})"

    ward = citizen.ward if citizen is not None else None
    if point_wkt is not None:
        matched_ward = db.scalar(
            select(Ward).where(
                func.ST_Contains(Ward.geom, func.ST_GeomFromEWKT(point_wkt))
            )
        )
        if matched_ward is not None:
            ward = matched_ward

    previous_complaints = 0
    if point_wkt is not None:
        previous_complaints = (
            db.scalar(
                select(func.count())
                .select_from(Complaint)
                .where(
                    Complaint.category_id == category.id,
                    Complaint.location.isnot(None),
                    # ~300m at this latitude. A coarse recurrence heuristic.
                    func.ST_DWithin(
                        Complaint.location,
                        func.ST_GeomFromEWKT(point_wkt),
                        0.003,
                    ),
                )
            )
            or 0
        )

    priority = calculate_priority(
        severity=classification["severity"],
        service_type=service_type,
        has_image=bool(images),
        previous_complaints=previous_complaints,
        age_hours=0.0,
        description=payload.description,
        safety_relevant=service_type == ServiceType.SAFETY.value,
    )

    now = datetime.now(timezone.utc)
    complaint = Complaint(
        public_id=_generate_public_id(db),
        citizen_id=citizen.id if citizen is not None else None,
        created_by_user_id=user.id,
        category_id=category.id,
        service_type=service_type,
        issue_type=payload.issue_type or classification["issue_type"],
        title=payload.title,
        description=payload.description,
        address=payload.address,
        location=location,
        status=ComplaintStatus.SUBMITTED.value,
        priority=priority["priority"],
        priority_score=priority["score"],
        severity=classification["severity"],
        department_id=category.default_department_id,
        ward_id=ward.id if ward is not None else None,
        sla_deadline=now + timedelta(hours=category.sla_hours),
        ai_summary=classification["explanation"],
    )
    db.add(complaint)
    db.flush()

    _add_history(
        db,
        complaint,
        from_status=None,
        to_status=ComplaintStatus.SUBMITTED.value,
        note="Complaint received from the citizen portal.",
        actor_user_id=user.id,
    )
    _add_history(
        db,
        complaint,
        from_status=ComplaintStatus.SUBMITTED.value,
        to_status=ComplaintStatus.AI_PROCESSING.value,
        note="AI triage started.",
        actor_user_id=None,
    )

    prediction_raw = {
        "matched_keywords": classification["matched_keywords"],
        "priority_factors": priority["factors"],
        "service_type": service_type,
    }
    if vision is not None:
        prediction_raw["vision"] = vision

    prediction_row = AIPrediction(
        complaint_id=complaint.id,
        provider=classification["provider"],
        model_name=classification["model_name"],
        predicted_category=classification["category_name"],
        predicted_issue_type=classification["issue_type"],
        severity=classification["severity"],
        suggested_priority=priority["priority"],
        confidence=classification["confidence"],
        explanation=classification["explanation"],
        raw=prediction_raw,
    )
    db.add(prediction_row)

    complaint.status = ComplaintStatus.PENDING_ASSIGNMENT.value
    _add_history(
        db,
        complaint,
        from_status=ComplaintStatus.AI_PROCESSING.value,
        to_status=ComplaintStatus.PENDING_ASSIGNMENT.value,
        note=(
            f"AI triage complete: {category.name}, severity "
            f"{classification['severity']}/5, priority {priority['priority']}."
        ),
        actor_user_id=None,
    )

    saved_paths: list[str] = []
    try:
        stored_images = _store_images(
            db,
            complaint,
            user,
            images,
            folder="complaints",
            kind="report",
        )
        for image in stored_images:
            saved_paths.append(image.storage_path)
        if stored_images and vision is not None:
            prediction_row.image_id = stored_images[0].id
    except Exception:
        for path in saved_paths:
            storage.delete(path)
        db.rollback()
        raise

    create_notification(
        db,
        user_id=user.id,
        title="Complaint received",
        message=(
            f"{complaint.public_id} was submitted and triaged as "
            f"{category.name} ({priority['priority']} priority)."
        ),
        category="complaint",
        link=f"/citizen/complaints/{complaint.id}",
    )

    record_audit(
        db,
        actor_user_id=user.id,
        action="complaint.create",
        entity_type="complaint",
        entity_id=complaint.id,
        details={
            "public_id": complaint.public_id,
            "service_type": service_type,
            "priority": priority["priority"],
        },
    )

    db.commit()

    db.expire_all()
    fresh = db.scalar(
        _base_complaint_query().where(Complaint.id == complaint.id)
    )
    return serialize_complaint(fresh or complaint)


# ---------------------------------------------------------------------------
# Read
# ---------------------------------------------------------------------------

def list_categories(db: Session, service_type: str | None = None) -> list[dict]:
    query = select(ComplaintCategory).where(ComplaintCategory.is_active.is_(True))
    if service_type:
        query = query.where(ComplaintCategory.service_type == service_type)
    rows = db.scalars(
        query.order_by(ComplaintCategory.service_type, ComplaintCategory.name)
    ).all()
    return [
        {
            "id": row.id,
            "code": row.code,
            "name": row.name,
            "service_type": row.service_type,
            "description": row.description,
            "default_severity": row.default_severity,
            "sla_hours": row.sla_hours,
        }
        for row in rows
    ]


def list_complaints(
    db: Session,
    user: User,
    *,
    service_type: str | None = None,
    statuses: list[str] | None = None,
    priority: str | None = None,
    department_id: int | None = None,
    ward_id: int | None = None,
    assigned_officer_id: int | None = None,
    search: str | None = None,
    overdue: bool | None = None,
    page: int = 1,
    size: int = 20,
    sort: str = "priority",
) -> dict:
    conditions = _scope_conditions(db, user)
    query = _base_complaint_query().where(*conditions)

    if service_type:
        query = query.where(Complaint.service_type == service_type)
    if statuses:
        query = query.where(Complaint.status.in_(statuses))
    if priority:
        query = query.where(Complaint.priority == priority)
    if department_id is not None:
        query = query.where(Complaint.department_id == department_id)
    if ward_id is not None:
        query = query.where(Complaint.ward_id == ward_id)
    if assigned_officer_id is not None:
        query = query.where(Complaint.assigned_officer_id == assigned_officer_id)
    if search:
        pattern = f"%{search.strip().lower()}%"
        query = query.where(
            or_(
                func.lower(Complaint.title).like(pattern),
                func.lower(Complaint.description).like(pattern),
                func.lower(Complaint.public_id).like(pattern),
                func.lower(func.coalesce(Complaint.address, "")).like(pattern),
            )
        )
    if overdue:
        query = query.where(
            Complaint.sla_deadline.isnot(None),
            Complaint.sla_deadline < datetime.now(timezone.utc),
            Complaint.status.in_(ACTIVE_COMPLAINT_STATUSES),
        )

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0

    if sort == "recent":
        order = (Complaint.created_at.desc(), Complaint.id.desc())
    elif sort == "oldest":
        order = (Complaint.created_at.asc(), Complaint.id.asc())
    elif sort == "sla":
        order = (Complaint.sla_deadline.asc().nulls_last(), Complaint.id.asc())
    else:
        order = (
            Complaint.priority_score.desc(),
            Complaint.created_at.desc(),
            Complaint.id.desc(),
        )

    items = list(
        db.scalars(
            query.order_by(*order).offset((page - 1) * size).limit(size)
        ).all()
    )
    return {
        "items": [serialize_complaint(item, include_history=False) for item in items],
        "total": total,
        "page": page,
        "size": size,
    }


def get_complaint(db: Session, user: User, complaint_id: int) -> dict:
    complaint = _fetch_visible_complaint(db, user, complaint_id)
    return serialize_complaint(complaint)


def get_image_file(
    db: Session, user: User, complaint_id: int, image_id: int
) -> tuple:
    complaint = _fetch_visible_complaint(db, user, complaint_id)
    image = db.get(ComplaintImage, image_id)
    if image is None or image.complaint_id != complaint.id:
        raise AppError(404, "Complaint image not found.")
    return storage.path_for(image.storage_path), image.content_type


def complaint_summary(db: Session, user: User) -> dict:
    conditions = _scope_conditions(db, user)

    def count(*extra) -> int:
        return (
            db.scalar(
                select(func.count()).select_from(Complaint).where(*conditions, *extra)
            )
            or 0
        )

    recent = list(
        db.scalars(
            _base_complaint_query()
            .where(*conditions)
            .order_by(Complaint.created_at.desc(), Complaint.id.desc())
            .limit(5)
        ).all()
    )
    unread = (
        db.scalar(
            select(func.count())
            .select_from(Notification)
            .where(
                Notification.user_id == user.id,
                Notification.is_read.is_(False),
            )
        )
        or 0
    )

    return {
        "total": count(),
        "submitted": count(Complaint.status.in_(_USER_SUMMARY[0])),
        "pending": count(Complaint.status.in_(_USER_SUMMARY[1])),
        "in_progress": count(Complaint.status.in_(_USER_SUMMARY[2])),
        "resolved": count(Complaint.status.in_(_USER_SUMMARY[3])),
        "high_priority": count(
            Complaint.priority.in_(
                (Priority.HIGH.value, Priority.CRITICAL.value)
            ),
            Complaint.status.in_(ACTIVE_COMPLAINT_STATUSES),
        ),
        "active": count(Complaint.status.in_(ACTIVE_COMPLAINT_STATUSES)),
        "pending_assignment": count(
            Complaint.status == ComplaintStatus.PENDING_ASSIGNMENT.value
        ),
        "verification_pending": count(
            Complaint.status == ComplaintStatus.VERIFICATION_PENDING.value
        ),
        "escalated": count(Complaint.status == ComplaintStatus.ESCALATED.value),
        "overdue": count(
            Complaint.status.in_(ACTIVE_COMPLAINT_STATUSES),
            Complaint.sla_deadline.is_not(None),
            Complaint.sla_deadline < datetime.now(timezone.utc),
        ),
        "unread_notifications": unread,
        "recent": [
            serialize_complaint(item, include_history=False) for item in recent
        ],
    }


# ---------------------------------------------------------------------------
# Workflow updates
# ---------------------------------------------------------------------------

def update_status(
    db: Session,
    user: User,
    complaint_id: int,
    payload: ComplaintStatusUpdateIn,
) -> dict:
    complaint = _fetch_manageable_complaint(db, user, complaint_id)
    target = payload.status.value
    previous = complaint.status

    allowed = STATUS_TRANSITIONS.get(previous, set())
    if target not in allowed:
        raise AppError(
            400,
            f"Cannot change status from '{previous}' to '{target}'.",
        )

    if user.role == UserRole.OFFICER.value and target not in OFFICER_TARGET_STATUSES:
        raise AppError(403, "Officers cannot set this complaint status.")

    complaint.status = target
    if target == ComplaintStatus.RESOLVED.value:
        complaint.resolved_at = datetime.now(timezone.utc)
        if payload.note:
            complaint.resolution_notes = payload.note
    if target == ComplaintStatus.CLOSED.value:
        complaint.closed_at = datetime.now(timezone.utc)
    if target == ComplaintStatus.REJECTED.value and not (payload.note or "").strip():
        raise AppError(400, "A reason is required when rejecting a complaint.")

    _add_history(
        db,
        complaint,
        from_status=previous,
        to_status=target,
        note=payload.note,
        actor_user_id=user.id,
    )

    if complaint.created_by_user_id and complaint.created_by_user_id != user.id:
        create_notification(
            db,
            user_id=complaint.created_by_user_id,
            title="Complaint status updated",
            message=(
                f"{complaint.public_id} is now '{target.replace('_', ' ')}'."
            ),
            category="complaint",
            link=f"/citizen/complaints/{complaint.id}",
        )

    record_audit(
        db,
        actor_user_id=user.id,
        action="complaint.status",
        entity_type="complaint",
        entity_id=complaint.id,
        details={"from": previous, "to": target, "note": payload.note},
    )

    db.commit()

    db.expire_all()
    fresh = db.scalar(_base_complaint_query().where(Complaint.id == complaint.id))
    return serialize_complaint(fresh or complaint)


def assign_complaint(
    db: Session,
    admin: User,
    complaint_id: int,
    payload: ComplaintAssignIn,
) -> dict:
    if admin.role != UserRole.ADMIN.value:
        raise AppError(403, "Only administrators can assign complaints.")

    complaint = _fetch_visible_complaint(db, admin, complaint_id)
    if complaint.status == ComplaintStatus.CLOSED.value:
        raise AppError(400, "Closed complaints cannot be reassigned.")

    officer = db.get(Officer, payload.officer_id)
    if officer is None or officer.user is None or not officer.user.is_active:
        raise AppError(404, "Officer not found or inactive.")

    if (
        complaint.assigned_officer_id == officer.id
        and complaint.status
        in {
            ComplaintStatus.ASSIGNED.value,
            ComplaintStatus.ACCEPTED.value,
            ComplaintStatus.IN_PROGRESS.value,
        }
    ):
        raise AppError(400, "This complaint is already assigned to that officer.")

    # Cancel any outstanding assignment first.
    for existing in complaint.assignments:
        if existing.status in {"pending", "accepted", "in_progress"}:
            existing.status = "cancelled"

    db.add(
        Assignment(
            complaint_id=complaint.id,
            officer_id=officer.id,
            assigned_by_user_id=admin.id,
            status="pending",
            note=payload.note,
        )
    )

    previous = complaint.status
    complaint.assigned_officer_id = officer.id
    complaint.department_id = officer.department_id
    complaint.status = ComplaintStatus.ASSIGNED.value

    _add_history(
        db,
        complaint,
        from_status=previous,
        to_status=ComplaintStatus.ASSIGNED.value,
        note=payload.note or f"Assigned to {officer.user.full_name}.",
        actor_user_id=admin.id,
    )

    create_notification(
        db,
        user_id=officer.user_id,
        title="New task assigned",
        message=(
            f"{complaint.public_id} ({complaint.priority} priority) was assigned to you."
        ),
        category="assignment",
        link=f"/officer/tasks/{complaint.id}",
    )

    record_audit(
        db,
        actor_user_id=admin.id,
        action="complaint.assign",
        entity_type="complaint",
        entity_id=complaint.id,
        details={"officer_id": officer.id, "note": payload.note},
    )

    db.commit()

    db.expire_all()
    fresh = db.scalar(_base_complaint_query().where(Complaint.id == complaint.id))
    return serialize_complaint(fresh or complaint)


def respond_to_assignment(
    db: Session,
    user: User,
    complaint_id: int,
    *,
    accept: bool,
    reason: str | None = None,
) -> dict:
    if user.role != UserRole.OFFICER.value:
        raise AppError(403, "Only officers can respond to assignments.")

    officer = get_officer_profile(db, user)
    if officer is None:
        raise AppError(403, "Officer profile not found.")

    complaint = _fetch_visible_complaint(db, user, complaint_id)
    if complaint.assigned_officer_id != officer.id:
        raise AppError(403, "This task is not assigned to you.")

    assignment = next(
        (
            item
            for item in reversed(complaint.assignments)
            if item.officer_id == officer.id and item.status == "pending"
        ),
        None,
    )
    if assignment is None:
        raise AppError(400, "There is no pending assignment for this task.")

    assignment.responded_at = datetime.now(timezone.utc)
    previous = complaint.status

    if accept:
        assignment.status = "accepted"
        complaint.status = ComplaintStatus.ACCEPTED.value
        note = "Officer accepted the assignment."
        _add_history(
            db,
            complaint,
            from_status=previous,
            to_status=complaint.status,
            note=note,
            actor_user_id=user.id,
        )
        if complaint.created_by_user_id:
            create_notification(
                db,
                user_id=complaint.created_by_user_id,
                title="Officer assigned",
                message=f"An officer accepted {complaint.public_id}.",
                category="complaint",
                link=f"/citizen/complaints/{complaint.id}",
            )
    else:
        if not (reason or "").strip():
            raise AppError(400, "A rejection reason is required.")
        assignment.status = "rejected"
        assignment.rejection_reason = reason
        complaint.assigned_officer_id = None
        complaint.status = ComplaintStatus.PENDING_ASSIGNMENT.value
        _add_history(
            db,
            complaint,
            from_status=previous,
            to_status=complaint.status,
            note=f"Officer rejected the assignment: {reason}",
            actor_user_id=user.id,
        )
        _notify_admins(
            db,
            "Assignment rejected",
            f"{user.full_name} rejected {complaint.public_id}: {reason}",
            f"/admin/complaints/{complaint.id}",
        )

    record_audit(
        db,
        actor_user_id=user.id,
        action="complaint.assignment_response",
        entity_type="complaint",
        entity_id=complaint.id,
        details={"accepted": accept, "reason": reason},
    )

    db.commit()

    db.expire_all()
    fresh = db.scalar(_base_complaint_query().where(Complaint.id == complaint.id))
    return serialize_complaint(fresh or complaint)


def add_evidence(
    db: Session,
    user: User,
    complaint_id: int,
    file: dict,
    description: str | None = None,
) -> dict:
    complaint = _fetch_manageable_complaint(db, user, complaint_id)

    if complaint.status in {
        ComplaintStatus.CLOSED.value,
        ComplaintStatus.PENDING_ASSIGNMENT.value,
    }:
        raise AppError(400, "Evidence cannot be added in the current status.")

    officer = get_officer_profile(db, user)
    assignment = None
    if officer is not None:
        assignment = next(
            (
                item
                for item in reversed(complaint.assignments)
                if item.officer_id == officer.id
            ),
            None,
        )

    try:
        images = _store_images(
            db,
            complaint,
            user,
            [file],
            folder="evidence",
            kind="evidence",
        )
    except Exception:
        db.rollback()
        raise

    image = images[0]
    db.add(
        CompletionEvidence(
            complaint_id=complaint.id,
            assignment_id=assignment.id if assignment else None,
            officer_id=officer.id if officer else None,
            image_id=image.id,
            description=description,
        )
    )

    previous = complaint.status
    if complaint.status in {
        ComplaintStatus.ACCEPTED.value,
        ComplaintStatus.IN_PROGRESS.value,
    }:
        complaint.status = ComplaintStatus.VERIFICATION_PENDING.value
        _add_history(
            db,
            complaint,
            from_status=previous,
            to_status=complaint.status,
            note=description or "Completion evidence uploaded; awaiting verification.",
            actor_user_id=user.id,
        )

    _notify_admins(
        db,
        "Completion evidence uploaded",
        f"{complaint.public_id} is ready for verification.",
        f"/admin/complaints/{complaint.id}",
    )

    record_audit(
        db,
        actor_user_id=user.id,
        action="complaint.evidence",
        entity_type="complaint",
        entity_id=complaint.id,
        details={"image_id": image.id, "description": description},
    )

    db.commit()

    db.expire_all()
    fresh = db.scalar(_base_complaint_query().where(Complaint.id == complaint.id))
    return serialize_complaint(fresh or complaint)


def add_report_images(
    db: Session,
    user: User,
    complaint_id: int,
    images: list[dict],
) -> dict:
    complaint = _fetch_visible_complaint(db, user, complaint_id)
    if user.role == UserRole.OFFICER.value:
        raise AppError(403, "Officers cannot attach report images.")

    try:
        _store_images(
            db,
            complaint,
            user,
            images,
            folder="complaints",
            kind="report",
        )
    except Exception:
        db.rollback()
        raise

    record_audit(
        db,
        actor_user_id=user.id,
        action="complaint.images",
        entity_type="complaint",
        entity_id=complaint.id,
        details={"added": len(images)},
    )
    db.commit()

    db.expire_all()
    fresh = db.scalar(_base_complaint_query().where(Complaint.id == complaint.id))
    return serialize_complaint(fresh or complaint)
