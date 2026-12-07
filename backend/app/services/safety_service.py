"""Women Safety reports and SOS emergency workflow.

Safety data has stricter privacy rules than civic complaints. Exact coordinates
are only returned to administrators and officers in the Women Safety Cell, and
SOS events are never part of officer task optimisation.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from uuid import uuid4
import hashlib
import hmac

from geoalchemy2.shape import from_shape, to_shape
from shapely.geometry import Point
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.enums import SafetyReportStatus, SOSStatus
from app.core.config import settings
from app.core.errors import AppError
from app.models.complaint import ComplaintImage
from app.models.citizen import Citizen
from app.models.department import Department
from app.models.officer import Officer
from app.models.safety import SafetyReport, SOSContactAlert, SOSEvent
from app.models.emergency_contact import EmergencyContact
from app.models.user import User
from app.schemas.auth import UserRole
from app.schemas.safety import SafetyReportCreateIn, SOSCreateIn
from app.services.audit_service import record_audit
from app.services.notification_service import create_notification
from app.services.storage_service import storage
from app.services.sms_service import send_sos_sms


SAFETY_DEPARTMENT_CODE = "DEMO-WS"

SAFETY_CATEGORIES = {
    "poor_lighting": "Poorly lit street or public space",
    "isolated_area": "Isolated or deserted area",
    "harassment": "Harassment or intimidation",
    "stalking": "Stalking or following",
    "unsafe_transport": "Unsafe public transport or waiting area",
    "other": "Other safety concern",
}

REPORT_TRANSITIONS = {
    SafetyReportStatus.REPORTED.value: {
        SafetyReportStatus.UNDER_REVIEW.value,
        SafetyReportStatus.RESOLVED.value,
    },
    SafetyReportStatus.UNDER_REVIEW.value: {
        SafetyReportStatus.RESOLVED.value,
        SafetyReportStatus.REPORTED.value,
    },
    SafetyReportStatus.RESOLVED.value: {SafetyReportStatus.UNDER_REVIEW.value},
}


def _point(latitude: float | None, longitude: float | None):
    if latitude is None or longitude is None:
        return None
    return from_shape(Point(longitude, latitude), srid=4326)


def _lat_lon(geometry) -> tuple[float | None, float | None]:
    if geometry is None:
        return None, None
    try:
        point = to_shape(geometry)
    except Exception:  # pragma: no cover - defensive
        return None, None
    return float(point.y), float(point.x)


def _public_id(prefix: str) -> str:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d")
    return f"{prefix}-{stamp}-{uuid4().hex[:6].upper()}"


def safety_department(db: Session) -> Department | None:
    return db.scalar(
        select(Department).where(Department.code == SAFETY_DEPARTMENT_CODE)
    )


def is_safety_staff(db: Session, user: User) -> bool:
    if user.role == UserRole.ADMIN.value:
        return True
    if user.role != UserRole.OFFICER.value:
        return False
    officer = db.scalar(select(Officer).where(Officer.user_id == user.id))
    if officer is None:
        return False
    department = db.get(Department, officer.department_id)
    return department is not None and department.code == SAFETY_DEPARTMENT_CODE


def permissions(db: Session, user: User) -> dict:
    officer = (
        db.scalar(select(Officer).where(Officer.user_id == user.id))
        if user.role == UserRole.OFFICER.value
        else None
    )
    department = db.get(Department, officer.department_id) if officer else None
    return {
        "can_manage": is_safety_staff(db, user),
        "role": user.role,
        "department_name": department.name if department else None,
    }


def _require_staff(db: Session, user: User) -> None:
    if not is_safety_staff(db, user):
        raise AppError(
            403,
            "Only administrators and Women Safety Cell officers can manage safety incidents.",
        )


def _sos_staff_recipients(
    db: Session, citizen_user_id: int
) -> tuple[set[tuple[int, str]], int | None, str]:
    """Return admins plus Women Safety Cell officers for the citizen's ward.

    If the citizen has no ward, or no Women Safety Cell officer is assigned to
    that ward, fall back to all active Women Safety Cell officers so an SOS is
    never silently left without a staff recipient.
    """
    recipients: set[tuple[int, str]] = set()
    admins = db.scalars(
        select(User).where(
            User.role == UserRole.ADMIN.value, User.is_active.is_(True)
        )
    ).all()
    recipients.update((admin.id, "/admin/safety") for admin in admins)

    department = safety_department(db)
    if department is None:
        return recipients, None, "admin_only_no_safety_department"

    citizen = db.scalar(select(Citizen).where(Citizen.user_id == citizen_user_id))
    ward_id = citizen.ward_id if citizen else None
    officer_query = (
        select(User)
        .join(Officer, Officer.user_id == User.id)
        .where(
            Officer.department_id == department.id,
            User.is_active.is_(True),
        )
    )
    routing_mode = "all_safety_officers_fallback"
    if ward_id is not None:
        ward_officers = db.scalars(
            officer_query.where(Officer.ward_id == ward_id)
        ).all()
        if ward_officers:
            officers = ward_officers
            routing_mode = "citizen_ward"
        else:
            officers = db.scalars(officer_query).all()
    else:
        officers = db.scalars(officer_query).all()

    recipients.update((officer.id, "/officer/safety") for officer in officers)
    return recipients, ward_id, routing_mode


def _report_images(report: SafetyReport) -> list[dict]:
    return [
        {
            "id": image.id,
            "original_name": image.original_name,
            "content_type": image.content_type,
            "size_bytes": image.size_bytes,
            "url": f"/api/safety/reports/{report.id}/images/{image.id}",
        }
        for image in report.images
    ]


def serialize_report(
    report: SafetyReport, *, include_private: bool, is_owner: bool
) -> dict:
    latitude, longitude = _lat_lon(report.location)
    reporter_name = None
    if report.is_anonymous:
        reporter_name = "Anonymous"
    elif include_private or is_owner:
        reporter_name = report.reporter.full_name if report.reporter else None

    return {
        "id": report.id,
        "public_id": report.public_id,
        "category": report.category,
        "description": report.description,
        "address": report.address if (include_private or is_owner) else None,
        "latitude": latitude if include_private else None,
        "longitude": longitude if include_private else None,
        "location_visible": include_private and report.location is not None,
        "status": report.status,
        "is_anonymous": report.is_anonymous,
        "reporter_name": reporter_name,
        "created_at": report.created_at,
        "reviewed_at": report.reviewed_at,
        "resolved_at": report.resolved_at,
        "images": _report_images(report),
    }


def _report_query():
    return select(SafetyReport).options(
        selectinload(SafetyReport.images), selectinload(SafetyReport.reporter)
    )


def _accessible_report(db: Session, user: User, report_id: int) -> SafetyReport:
    report = db.scalar(_report_query().where(SafetyReport.id == report_id))
    if report is None:
        raise AppError(404, "Safety report not found.")
    staff = is_safety_staff(db, user)
    owner = report.reporter_user_id == user.id
    if not staff and not owner:
        raise AppError(403, "You do not have access to this safety report.")
    return report


def list_reports(
    db: Session,
    user: User,
    *,
    status: str | None = None,
    category: str | None = None,
    search: str | None = None,
    page: int = 1,
    size: int = 20,
) -> dict:
    staff = is_safety_staff(db, user)
    if not staff and user.role not in {
        UserRole.CITIZEN.value,
        UserRole.ADMIN.value,
        UserRole.OFFICER.value,
    }:
        raise AppError(403, "You do not have access to safety reports.")
    if user.role == UserRole.OFFICER.value and not staff:
        raise AppError(403, "Only Women Safety Cell officers can view safety reports.")

    query = _report_query()
    if not staff:
        query = query.where(SafetyReport.reporter_user_id == user.id)
    if status:
        query = query.where(SafetyReport.status == status)
    if category:
        query = query.where(SafetyReport.category == category)
    if search:
        pattern = f"%{search.strip().lower()}%"
        query = query.where(
            or_(
                func.lower(SafetyReport.public_id).like(pattern),
                func.lower(SafetyReport.description).like(pattern),
                func.lower(func.coalesce(SafetyReport.address, "")).like(pattern),
            )
        )

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    reports = list(
        db.scalars(
            query.order_by(SafetyReport.created_at.desc(), SafetyReport.id.desc())
            .offset((page - 1) * size)
            .limit(size)
        ).all()
    )
    return {
        "items": [
            serialize_report(report, include_private=staff, is_owner=True)
            for report in reports
        ],
        "total": total,
        "page": page,
        "size": size,
    }


def get_report(db: Session, user: User, report_id: int) -> dict:
    report = _accessible_report(db, user, report_id)
    staff = is_safety_staff(db, user)
    return serialize_report(
        report, include_private=staff, is_owner=report.reporter_user_id == user.id
    )


def create_report(
    db: Session,
    user: User,
    payload: SafetyReportCreateIn,
    images: list[dict] | None = None,
) -> dict:
    if payload.category not in SAFETY_CATEGORIES:
        raise AppError(400, "Unknown safety category.")

    report = SafetyReport(
        public_id=_public_id("SR"),
        reporter_user_id=user.id,
        category=payload.category,
        description=payload.description,
        address=payload.address,
        location=_point(payload.latitude, payload.longitude),
        status=SafetyReportStatus.REPORTED.value,
        is_anonymous=payload.is_anonymous,
    )
    db.add(report)
    db.flush()

    for image in images or []:
        path = storage.save(
            image["data"], image["filename"], image["content_type"], "safety"
        )
        db.add(
            ComplaintImage(
                safety_report_id=report.id,
                storage_path=path,
                original_name=image["filename"],
                content_type=image["content_type"],
                size_bytes=len(image["data"]),
                kind="safety",
                uploaded_by_user_id=user.id,
            )
        )

    record_audit(
        db,
        actor_user_id=user.id,
        action="safety.report.create",
        entity_type="safety_report",
        entity_id=report.id,
        details={"category": report.category, "anonymous": report.is_anonymous},
    )

    department = safety_department(db)
    if department is not None:
        staff_users = db.scalars(
            select(User)
            .join(Officer, Officer.user_id == User.id)
            .where(
                Officer.department_id == department.id,
                User.is_active.is_(True),
            )
        ).all()
        for staff_user in staff_users:
            create_notification(
                db,
                user_id=staff_user.id,
                title="New Women Safety report",
                message=(
                    f"{report.public_id} ({SAFETY_CATEGORIES[report.category]}) "
                    "needs review."
                ),
                category="safety",
                link="/officer/safety",
            )

    db.commit()
    db.expire_all()
    fresh = db.scalar(_report_query().where(SafetyReport.id == report.id))
    return serialize_report(fresh or report, include_private=False, is_owner=True)


def update_report_status(
    db: Session, user: User, report_id: int, status: str, note: str | None
) -> dict:
    _require_staff(db, user)
    report = _accessible_report(db, user, report_id)
    allowed = REPORT_TRANSITIONS.get(report.status, set())
    if status not in allowed:
        raise AppError(
            400,
            f"Cannot change safety report status from '{report.status}' to '{status}'.",
        )

    previous = report.status
    report.status = status
    now = datetime.now(timezone.utc)
    if status == SafetyReportStatus.UNDER_REVIEW.value:
        report.reviewed_at = now
        report.resolved_at = None
    if status == SafetyReportStatus.RESOLVED.value:
        report.resolved_at = now

    if report.reporter_user_id:
        create_notification(
            db,
            user_id=report.reporter_user_id,
            title="Safety report updated",
            message=(
                f"{report.public_id} is now '{status.replace('_', ' ')}'."
                + (f" Note: {note}" if note else "")
            ),
            category="safety",
            link="/citizen/safety",
        )

    record_audit(
        db,
        actor_user_id=user.id,
        action="safety.report.status",
        entity_type="safety_report",
        entity_id=report.id,
        details={"from": previous, "to": status, "note": note},
    )
    db.commit()
    db.expire_all()
    fresh = db.scalar(_report_query().where(SafetyReport.id == report.id))
    return serialize_report(fresh or report, include_private=True, is_owner=False)


def get_report_image_file(
    db: Session, user: User, report_id: int, image_id: int
) -> tuple:
    report = _accessible_report(db, user, report_id)
    image = db.get(ComplaintImage, image_id)
    if image is None or image.safety_report_id != report.id:
        raise AppError(404, "Image not found.")
    return storage.path_for(image.storage_path), image.content_type


# ---------------------------------------------------------------------------
# SOS emergency workflow
# ---------------------------------------------------------------------------

def _sos_query():
    return select(SOSEvent).options(
        selectinload(SOSEvent.user),
        selectinload(SOSEvent.acknowledged_by),
        selectinload(SOSEvent.contact_alerts),
    )


def serialize_sos(
    event: SOSEvent, *, include_private: bool, is_owner: bool = False
) -> dict:
    latitude, longitude = _lat_lon(event.location)
    return {
        "id": event.id,
        "public_id": event.public_id,
        "status": event.status,
        "message": event.message if (include_private or is_owner) else None,
        "address": event.address if (include_private or is_owner) else None,
        "latitude": latitude if include_private else None,
        "longitude": longitude if include_private else None,
        "location_visible": include_private and event.location is not None,
        "user_name": (
            event.user.full_name if include_private and event.user else None
        ),
        "admin_notes": event.admin_notes if include_private else None,
        "created_at": event.created_at,
        "acknowledged_at": event.acknowledged_at,
        "resolved_at": event.resolved_at,
        "contact_ack_deadline_at": event.contact_ack_deadline_at,
        "contact_escalated_at": event.contact_escalated_at,
        "contact_notifications": [
            {
                "contact_name": alert.contact_name,
                "sms_status": alert.sms_status,
                "sent_at": alert.sent_at,
                "delivered_at": alert.delivered_at,
                "acknowledged_at": alert.acknowledged_at,
                "response": alert.response,
                "demo_ack_url": (
                    f"{(settings.public_api_base_url or 'http://127.0.0.1:8000').rstrip('/')}/api/safety/sos/contact-ack/{_contact_ack_token(alert.id, event.id)}"
                    if is_owner and settings.sms_mode == "demo"
                    else None
                ),
                "demo_message_preview": (
                    f"UrbanOS emergency alert: SOS {event.public_id}. A person needs urgent assistance. "
                    f"If you can respond, open: {(settings.public_api_base_url or 'http://127.0.0.1:8000').rstrip('/')}/api/safety/sos/contact-ack/{_contact_ack_token(alert.id, event.id)}. "
                    "Acknowledging confirms receipt only. [DEMO ONLY — NOT SENT]"
                    if is_owner and settings.sms_mode == "demo"
                    else None
                ),
            }
            for alert in (event.contact_alerts or [])
        ],
    }


def _ack_token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _contact_ack_token(alert_id: int, event_id: int) -> str:
    payload = f"{event_id}:{alert_id}".encode("utf-8")
    signature = hmac.new(settings.secret_key.encode("utf-8"), payload, hashlib.sha256).hexdigest()
    return f"{alert_id}.{signature}"


def create_sos(db: Session, user: User, payload: SOSCreateIn) -> dict:
    event = SOSEvent(
        public_id=_public_id("SOS"),
        user_id=user.id,
        location=_point(payload.latitude, payload.longitude),
        address=payload.address,
        status=SOSStatus.ACTIVE.value,
        message=payload.message,
    )
    now = datetime.now(timezone.utc)
    event.contact_ack_deadline_at = now + timedelta(
        seconds=max(30, settings.sos_contact_ack_timeout_seconds)
    )
    db.add(event)
    db.flush()

    # Snapshot opted-in contacts for this specific emergency. The raw
    # acknowledgement token is sent only in the SMS link; only its hash is stored.
    contacts = db.scalars(
        select(EmergencyContact).where(
            EmergencyContact.user_id == user.id,
            EmergencyContact.sms_consent.is_(True),
        ).order_by(EmergencyContact.is_primary.desc(), EmergencyContact.id.asc())
    ).all()
    for contact in contacts:
        alert = SOSContactAlert(
            event_id=event.id,
            contact_id=contact.id,
            contact_name=contact.name,
            phone=contact.phone,
            token_hash="pending",  # replaced after the alert receives its database id
            sms_status="pending",
        )
        db.add(alert)
        db.flush()
        token = _contact_ack_token(alert.id, event.id)
        alert.token_hash = _ack_token_hash(token)

    recipients, ward_id, routing_mode = _sos_staff_recipients(db, user.id)

    for user_id, link in recipients:
        if user_id == user.id:
            continue
        create_notification(
            db,
            user_id=user_id,
            title="SOS alert",
            message=(
                f"{event.public_id} was raised"
                + (f" near {event.address}" if event.address else "")
                + ". Open the safety console immediately."
            ),
            category="sos",
            link=link,
        )

    record_audit(
        db,
        actor_user_id=user.id,
        action="safety.sos.create",
        entity_type="sos_event",
        entity_id=event.id,
        details={
            "address_provided": bool(event.address),
            "citizen_ward_id": ward_id,
            "staff_routing_mode": routing_mode,
        },
    )
    db.commit()
    db.expire_all()
    fresh = db.scalar(_sos_query().where(SOSEvent.id == event.id))
    return serialize_sos(fresh or event, include_private=False, is_owner=True)


def acknowledge_sos_contact(db: Session, token: str, response: str) -> dict:
    alert = db.scalar(
        select(SOSContactAlert).where(SOSContactAlert.token_hash == _ack_token_hash(token))
    )
    if alert is None:
        raise AppError(404, "This acknowledgement link is invalid or has expired.")
    if response not in {"can_help", "cannot_help"}:
        raise AppError(400, "Choose whether you can help or cannot help.")
    event = db.get(SOSEvent, alert.event_id)
    if event is None or event.status in {SOSStatus.RESOLVED.value, SOSStatus.CANCELLED.value}:
        raise AppError(410, "This SOS is no longer active.")
    if alert.acknowledged_at is None:
        alert.acknowledged_at = datetime.now(timezone.utc)
        alert.response = response
        alert.sms_status = "acknowledged" if response == "can_help" else "cannot_help"
        record_audit(
            db,
            actor_user_id=None,
            action="safety.sos.contact_acknowledge",
            entity_type="sos_event",
            entity_id=event.id,
            details={"contact_alert_id": alert.id, "contact_name": alert.contact_name, "response": response},
        )
        create_notification(
            db,
            user_id=event.user_id,
            title="Emergency contact responded",
            message=(
                f"{alert.contact_name} can help with your SOS {event.public_id}."
                if response == "can_help"
                else f"{alert.contact_name} cannot help with your SOS {event.public_id}; escalation remains active."
            ),
            category="sos",
            link="/citizen/safety",
        )
        db.commit()
    return {"event_public_id": event.public_id, "contact_name": alert.contact_name}


def process_pending_sos_contact_sms(db: Session) -> int:
    """Submit queued contact alerts to MSG91 without delaying SOS creation."""
    alerts = db.scalars(
        select(SOSContactAlert)
        .join(SOSEvent, SOSEvent.id == SOSContactAlert.event_id)
        .where(
            SOSContactAlert.sms_status == "pending",
            SOSEvent.status.in_([SOSStatus.ACTIVE.value, SOSStatus.ACKNOWLEDGED.value]),
        )
        .order_by(SOSContactAlert.id.asc())
        .limit(50)
        .with_for_update(skip_locked=True)
    ).all()
    processed = 0
    api_base = (settings.public_api_base_url or "").rstrip("/")
    if settings.sms_mode == "demo" and not api_base:
        # Local development default; use PUBLIC_API_BASE_URL when testing on another device.
        api_base = "http://127.0.0.1:8000"
    for alert in alerts:
        event = db.get(SOSEvent, alert.event_id)
        if event is None:
            alert.sms_status = "failed"
            alert.error_message = "SOS event no longer exists."
            continue
        if not api_base:
            alert.sms_status = "not_configured"
            alert.error_message = "PUBLIC_API_BASE_URL is not configured for live SMS."
            processed += 1
            continue
        token = _contact_ack_token(alert.id, event.id)
        ack_url = f"{api_base}/api/safety/sos/contact-ack/{token}"
        sms_status, request_id, error = send_sos_sms(
            phone=alert.phone,
            sos_public_id=event.public_id,
            acknowledgement_url=ack_url,
            client_id=str(alert.id),
        )
        alert.sms_status = sms_status
        alert.provider_request_id = request_id
        alert.error_message = error
        if sms_status in {"accepted", "simulated"}:
            alert.sent_at = datetime.now(timezone.utc)
        processed += 1
    if alerts:
        db.commit()
    return processed


def update_sos_sms_delivery(db: Session, request_id: str, delivered: bool) -> bool:
    alert = db.scalar(select(SOSContactAlert).where(SOSContactAlert.provider_request_id == request_id))
    if alert is None:
        return False
    if delivered:
        alert.delivered_at = datetime.now(timezone.utc)
        if alert.acknowledged_at is None:
            alert.sms_status = "delivered"
    else:
        alert.error_message = "SMS gateway reported delivery failure."
        if alert.acknowledged_at is None:
            alert.sms_status = "failed"
    db.commit()
    return True


def process_due_sos_escalations(db: Session) -> int:
    """Escalate active SOS events when no opted-in contact acknowledged in time."""
    now = datetime.now(timezone.utc)
    events = db.scalars(
        select(SOSEvent).where(
            SOSEvent.status == SOSStatus.ACTIVE.value,
            SOSEvent.contact_ack_deadline_at.is_not(None),
            SOSEvent.contact_ack_deadline_at <= now,
            SOSEvent.contact_escalated_at.is_(None),
            ~select(SOSContactAlert.id).where(
                SOSContactAlert.event_id == SOSEvent.id,
                SOSContactAlert.response == "can_help",
            ).exists(),
        ).with_for_update(skip_locked=True)
    ).all()
    escalated = 0
    for event in events:
        recipients, ward_id, routing_mode = _sos_staff_recipients(db, event.user_id)
        for recipient_id, link in recipients:
            create_notification(
                db,
                user_id=recipient_id,
                title="URGENT: SOS contact did not acknowledge",
                message=(
                    f"No saved emergency contact acknowledged {event.public_id} "
                    "within the response window. Please urgently check the SOS queue."
                ),
                category="sos",
                link=link,
            )
        event.contact_escalated_at = now
        record_audit(
            db,
            actor_user_id=None,
            action="safety.sos.contact_escalated",
            entity_type="sos_event",
            entity_id=event.id,
            details={
                "reason": "no_emergency_contact_acknowledgement",
                "citizen_ward_id": ward_id,
                "staff_routing_mode": routing_mode,
            },
        )
        escalated += 1
    if events:
        db.commit()
    return escalated


def list_sos(
    db: Session,
    user: User,
    *,
    status: str | None = None,
    active_only: bool = False,
    page: int = 1,
    size: int = 20,
) -> dict:
    _require_staff(db, user)
    query = _sos_query()
    if active_only:
        query = query.where(
            SOSEvent.status.in_([SOSStatus.ACTIVE.value, SOSStatus.ACKNOWLEDGED.value])
        )
    elif status:
        query = query.where(SOSEvent.status == status)

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    events = list(
        db.scalars(
            query.order_by(SOSEvent.created_at.desc(), SOSEvent.id.desc())
            .offset((page - 1) * size)
            .limit(size)
        ).all()
    )
    return {
        "items": [
            serialize_sos(event, include_private=True, is_owner=False)
            for event in events
        ],
        "total": total,
        "page": page,
        "size": size,
    }


def list_my_sos(
    db: Session, user: User, *, page: int = 1, size: int = 20
) -> dict:
    query = _sos_query().where(SOSEvent.user_id == user.id)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    events = list(
        db.scalars(
            query.order_by(SOSEvent.created_at.desc(), SOSEvent.id.desc())
            .offset((page - 1) * size)
            .limit(size)
        ).all()
    )
    return {
        "items": [
            serialize_sos(event, include_private=False, is_owner=True)
            for event in events
        ],
        "total": total,
        "page": page,
        "size": size,
    }


def _accessible_sos(db: Session, user: User, event_id: int) -> SOSEvent:
    event = db.scalar(_sos_query().where(SOSEvent.id == event_id))
    if event is None:
        raise AppError(404, "SOS event not found.")
    if not is_safety_staff(db, user) and event.user_id != user.id:
        raise AppError(403, "You do not have access to this SOS event.")
    return event


def acknowledge_sos(db: Session, user: User, event_id: int) -> dict:
    _require_staff(db, user)
    event = _accessible_sos(db, user, event_id)
    if event.status != SOSStatus.ACTIVE.value:
        raise AppError(400, "Only an active SOS can be acknowledged.")
    event.status = SOSStatus.ACKNOWLEDGED.value
    event.acknowledged_at = datetime.now(timezone.utc)
    event.acknowledged_by_user_id = user.id

    create_notification(
        db,
        user_id=event.user_id,
        title="SOS acknowledged",
        message=(
            f"{event.public_id} has been acknowledged by the Women Safety Cell. "
            "Help is being coordinated."
        ),
        category="sos",
        link="/citizen/safety",
    )
    record_audit(
        db,
        actor_user_id=user.id,
        action="safety.sos.acknowledge",
        entity_type="sos_event",
        entity_id=event.id,
    )
    db.commit()
    db.expire_all()
    fresh = db.scalar(_sos_query().where(SOSEvent.id == event.id))
    return serialize_sos(fresh or event, include_private=True)


def resolve_sos(
    db: Session, user: User, event_id: int, note: str | None
) -> dict:
    _require_staff(db, user)
    event = _accessible_sos(db, user, event_id)
    if event.status not in {
        SOSStatus.ACTIVE.value,
        SOSStatus.ACKNOWLEDGED.value,
    }:
        raise AppError(400, "This SOS event is not open.")
    event.status = SOSStatus.RESOLVED.value
    event.resolved_at = datetime.now(timezone.utc)
    if note:
        event.admin_notes = note

    create_notification(
        db,
        user_id=event.user_id,
        title="SOS resolved",
        message=(
            f"{event.public_id} has been marked resolved by the Women Safety Cell."
            + (f" Note: {note}" if note else "")
        ),
        category="sos",
        link="/citizen/safety",
    )
    record_audit(
        db,
        actor_user_id=user.id,
        action="safety.sos.resolve",
        entity_type="sos_event",
        entity_id=event.id,
        details={"note": note},
    )
    db.commit()
    db.expire_all()
    fresh = db.scalar(_sos_query().where(SOSEvent.id == event.id))
    return serialize_sos(fresh or event, include_private=True)


def cancel_sos(db: Session, user: User, event_id: int) -> dict:
    event = _accessible_sos(db, user, event_id)
    if event.user_id != user.id:
        raise AppError(403, "Only the person who raised the SOS can cancel it.")
    if event.status not in {
        SOSStatus.ACTIVE.value,
        SOSStatus.ACKNOWLEDGED.value,
    }:
        raise AppError(400, "This SOS event is not open.")
    event.status = SOSStatus.CANCELLED.value
    record_audit(
        db,
        actor_user_id=user.id,
        action="safety.sos.cancel",
        entity_type="sos_event",
        entity_id=event.id,
    )
    db.commit()
    db.expire_all()
    fresh = db.scalar(_sos_query().where(SOSEvent.id == event.id))
    return serialize_sos(fresh or event, include_private=False, is_owner=True)
