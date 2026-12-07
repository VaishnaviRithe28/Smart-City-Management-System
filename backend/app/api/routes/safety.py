from fastapi import APIRouter, Body, Depends, File, Form, Header, Query, UploadFile, status
from fastapi.responses import FileResponse, HTMLResponse
from sqlalchemy.orm import Session
from sqlalchemy import select
import hmac
from html import escape

from app.api.deps import get_current_active_user, get_current_citizen, get_db
from app.core.errors import AppError
from app.models.user import User
from app.models.emergency_contact import EmergencyContact
from app.schemas.safety import (
    EmergencyContactCreateIn,
    EmergencyContactListOut,
    EmergencyContactOut,
    EmergencyContactUpdateIn,
    SafetyPermissionOut,
    SafetyReportCreateIn,
    SafetyReportListOut,
    SafetyReportOut,
    SafetyReportStatusIn,
    SOSCreateIn,
    SOSListOut,
    SOSNoteIn,
    SOSOut,
)
from app.services import safety_service


router = APIRouter(prefix="/safety", tags=["safety"])

MAX_SAFETY_IMAGES = 5


async def _read_uploads(
    files: list[UploadFile], *, limit: int = MAX_SAFETY_IMAGES
) -> list[dict]:
    if not files:
        return []
    real_files = [item for item in files if item is not None and item.filename]
    if len(real_files) > limit:
        raise AppError(400, f"A maximum of {limit} images can be uploaded at once.")

    payloads: list[dict] = []
    for item in real_files:
        data = await item.read()
        if not data:
            continue
        payloads.append(
            {
                "data": data,
                "filename": item.filename or "upload.jpg",
                "content_type": item.content_type,
            }
        )
    return payloads



@router.get("/emergency-contacts", response_model=EmergencyContactListOut)
def list_emergency_contacts(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_citizen),
) -> dict:
    rows = list(db.scalars(
        select(EmergencyContact).where(EmergencyContact.user_id == user.id)
        .order_by(EmergencyContact.is_primary.desc(), EmergencyContact.created_at.asc())
    ).all())
    return {"items": rows, "total": len(rows)}


@router.post("/emergency-contacts", response_model=EmergencyContactOut, status_code=status.HTTP_201_CREATED)
def create_emergency_contact(
    payload: EmergencyContactCreateIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_citizen),
) -> EmergencyContact:
    count = db.query(EmergencyContact).filter(EmergencyContact.user_id == user.id).count()
    if count >= 5:
        raise AppError(400, "You can save up to 5 emergency contacts.")
    if payload.is_primary:
        db.query(EmergencyContact).filter(EmergencyContact.user_id == user.id).update({"is_primary": False})
    contact = EmergencyContact(user_id=user.id, **payload.model_dump())
    db.add(contact)
    db.commit()
    db.refresh(contact)
    return contact


@router.put("/emergency-contacts/{contact_id}", response_model=EmergencyContactOut)
def update_emergency_contact(
    contact_id: int,
    payload: EmergencyContactUpdateIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_citizen),
) -> EmergencyContact:
    contact = db.scalar(select(EmergencyContact).where(
        EmergencyContact.id == contact_id, EmergencyContact.user_id == user.id
    ))
    if contact is None:
        raise AppError(404, "Emergency contact not found.")
    if payload.is_primary:
        db.query(EmergencyContact).filter(
            EmergencyContact.user_id == user.id, EmergencyContact.id != contact_id
        ).update({"is_primary": False})
    for key, value in payload.model_dump().items():
        setattr(contact, key, value)
    db.commit()
    db.refresh(contact)
    return contact


@router.delete("/emergency-contacts/{contact_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_emergency_contact(
    contact_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_citizen),
) -> None:
    contact = db.scalar(select(EmergencyContact).where(
        EmergencyContact.id == contact_id, EmergencyContact.user_id == user.id
    ))
    if contact is None:
        raise AppError(404, "Emergency contact not found.")
    db.delete(contact)
    db.commit()
    return None


@router.get("/sos/contact-ack/{token}", response_class=HTMLResponse, include_in_schema=False)
def show_sos_contact_acknowledgement(
    token: str,
    db: Session = Depends(get_db),
) -> HTMLResponse:
    from hashlib import sha256
    from app.models.safety import SOSContactAlert, SOSEvent

    token_hash = sha256(token.encode("utf-8")).hexdigest()
    alert = db.scalar(select(SOSContactAlert).where(SOSContactAlert.token_hash == token_hash))
    if alert is None:
        return HTMLResponse("<h2>Invalid acknowledgement link</h2><p>Please contact the person who sent you this alert.</p>", status_code=404)
    event = db.get(SOSEvent, alert.event_id)
    if event is None or event.status in {"resolved", "cancelled"}:
        return HTMLResponse("<h2>This SOS is no longer active.</h2>", status_code=410)
    if alert.acknowledged_at is not None:
        recorded = "can help" if alert.response == "can_help" else "cannot help"
        return HTMLResponse(f"<h2>Thank you, {escape(alert.contact_name)}.</h2><p>You already responded that you {recorded} with SOS {escape(event.public_id)}.</p>")
    action = f"/api/safety/sos/contact-ack/{escape(token)}"
    page = f"""<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Confirm SOS response</title><body style="font-family:Arial,sans-serif;max-width:560px;margin:48px auto;padding:20px;color:#172033"><h2>Emergency assistance requested</h2><p>{escape(alert.contact_name)}, you were listed as an emergency contact for SOS <b>{escape(event.public_id)}</b>.</p><p>Please select your actual response. If you cannot help, UrbanOS will continue the escalation process.</p><form method="post" action="{action}" style="display:grid;gap:12px"><button name="response" value="can_help" style="background:#15803d;color:white;border:0;border-radius:8px;padding:14px 20px;font-size:16px">I can help</button><button name="response" value="cannot_help" style="background:#475569;color:white;border:0;border-radius:8px;padding:14px 20px;font-size:16px">I cannot help</button></form><p style="color:#64748b;font-size:13px">This records your response only. It does not mean emergency services have been dispatched.</p></body></html>"""
    return HTMLResponse(page)


@router.post("/sos/contact-ack/{token}", response_class=HTMLResponse, include_in_schema=False)
def acknowledge_sos_by_contact(
    token: str,
    response: str = Form(...),
    db: Session = Depends(get_db),
) -> HTMLResponse:
    try:
        result = safety_service.acknowledge_sos_contact(db, token, response)
    except AppError as exc:
        return HTMLResponse(f"<h2>{escape(exc.detail)}</h2>", status_code=exc.status_code)
    return HTMLResponse(
        f"<h2>Thank you, {escape(result['contact_name'])}.</h2>"
        f"<p>Your response for SOS {escape(result['event_public_id'])} has been recorded.</p>"
        "<p>Please contact the person directly and call emergency services if needed.</p>"
    )


@router.post("/sos/sms-delivery-webhook", include_in_schema=False)
def sos_sms_delivery_webhook(
    payload: dict = Body(...),
    webhook_secret: str = Header(default="", alias="X-MSG91-Webhook-Secret"),
    db: Session = Depends(get_db),
) -> dict:
    from app.core.config import settings
    if not settings.msg91_webhook_secret or not hmac.compare_digest(webhook_secret, settings.msg91_webhook_secret):
        raise AppError(403, "Invalid SMS webhook credentials.")
    request_id = str(payload.get("requestId") or payload.get("request_id") or "")
    event_name = str(payload.get("eventName") or payload.get("event") or "").lower()
    if not request_id:
        raise AppError(400, "SMS delivery report is missing requestId.")
    delivered = event_name in {"delivered", "delivery_success", "success"}
    updated = safety_service.update_sos_sms_delivery(db, request_id, delivered)
    return {"updated": updated}


@router.get(
    "/permissions",
    response_model=SafetyPermissionOut,
    summary="Current user's Women Safety management permissions",
)
def get_permissions(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
) -> dict:
    return safety_service.permissions(db, user)


@router.get("/categories", summary="Available safety report categories")
def list_categories(
    _: User = Depends(get_current_active_user),
) -> list[dict]:
    return [
        {"value": code, "label": label}
        for code, label in safety_service.SAFETY_CATEGORIES.items()
    ]


@router.post(
    "/reports",
    response_model=SafetyReportOut,
    status_code=status.HTTP_201_CREATED,
    summary="Submit a non-emergency safety report with optional photographs",
)
async def create_report(
    category: str = Form(...),
    description: str = Form(...),
    address: str | None = Form(default=None),
    latitude: float | None = Form(default=None),
    longitude: float | None = Form(default=None),
    is_anonymous: bool = Form(default=False),
    files: list[UploadFile] = File(default=[]),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
) -> dict:
    payload = SafetyReportCreateIn(
        category=category,
        description=description,
        address=address,
        latitude=latitude,
        longitude=longitude,
        is_anonymous=is_anonymous,
    )
    images = await _read_uploads(files)
    return safety_service.create_report(db, user, payload, images)


@router.get(
    "/reports",
    response_model=SafetyReportListOut,
    summary="Safety reports visible to the current user",
)
def list_reports(
    status_filter: str | None = Query(default=None, alias="status"),
    category: str | None = Query(default=None),
    search: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
) -> dict:
    return safety_service.list_reports(
        db,
        user,
        status=status_filter,
        category=category,
        search=search,
        page=page,
        size=size,
    )


@router.get(
    "/reports/{report_id}",
    response_model=SafetyReportOut,
    summary="Safety report detail (privacy-filtered)",
)
def get_report(
    report_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
) -> dict:
    return safety_service.get_report(db, user, report_id)


@router.patch(
    "/reports/{report_id}/status",
    response_model=SafetyReportOut,
    summary="Advance a safety report status (Women Safety Cell / admin)",
)
def update_report_status(
    report_id: int,
    payload: SafetyReportStatusIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
) -> dict:
    return safety_service.update_report_status(
        db, user, report_id, payload.status.value, payload.note
    )


@router.get(
    "/reports/{report_id}/images/{image_id}",
    summary="Fetch a stored safety report photograph",
)
def get_report_image(
    report_id: int,
    image_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
) -> FileResponse:
    path, content_type = safety_service.get_report_image_file(
        db, user, report_id, image_id
    )
    return FileResponse(path, media_type=content_type)


@router.post(
    "/sos",
    response_model=SOSOut,
    status_code=status.HTTP_201_CREATED,
    summary="Raise an emergency SOS alert",
)
def create_sos(
    payload: SOSCreateIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
) -> dict:
    return safety_service.create_sos(db, user, payload)


@router.get(
    "/sos/mine",
    response_model=SOSListOut,
    summary="SOS events raised by the current user",
)
def list_my_sos(
    page: int = Query(default=1, ge=1),
    size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
) -> dict:
    return safety_service.list_my_sos(db, user, page=page, size=size)


@router.get(
    "/sos",
    response_model=SOSListOut,
    summary="SOS emergency queue (Women Safety Cell / admin)",
)
def list_sos(
    status_filter: str | None = Query(default=None, alias="status"),
    active_only: bool = Query(default=False),
    page: int = Query(default=1, ge=1),
    size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
) -> dict:
    return safety_service.list_sos(
        db,
        user,
        status=status_filter,
        active_only=active_only,
        page=page,
        size=size,
    )


@router.get(
    "/sos/{event_id}",
    response_model=SOSOut,
    summary="SOS event detail (privacy-filtered)",
)
def get_sos(
    event_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
) -> dict:
    event = safety_service._accessible_sos(db, user, event_id)
    staff = safety_service.is_safety_staff(db, user)
    return safety_service.serialize_sos(
        event, include_private=staff, is_owner=event.user_id == user.id
    )


@router.post(
    "/sos/{event_id}/acknowledge",
    response_model=SOSOut,
    summary="Acknowledge an active SOS (Women Safety Cell / admin)",
)
def acknowledge_sos(
    event_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
) -> dict:
    return safety_service.acknowledge_sos(db, user, event_id)


@router.post(
    "/sos/{event_id}/resolve",
    response_model=SOSOut,
    summary="Resolve an open SOS (Women Safety Cell / admin)",
)
def resolve_sos(
    event_id: int,
    payload: SOSNoteIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
) -> dict:
    return safety_service.resolve_sos(db, user, event_id, payload.note)


@router.post(
    "/sos/{event_id}/cancel",
    response_model=SOSOut,
    summary="Cancel your own open SOS",
)
def cancel_sos(
    event_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
) -> dict:
    return safety_service.cancel_sos(db, user, event_id)
