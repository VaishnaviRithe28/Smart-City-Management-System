from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_active_user, get_db
from app.models.user import User
from app.schemas.notification import (
    MessageOut,
    NotificationListOut,
    NotificationOut,
    NotificationReadIn,
)
from app.services import notification_service


router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("", response_model=NotificationListOut, summary="List in-app notifications")
def list_notifications(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
    unread_only: bool = Query(default=False),
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
) -> dict:
    return notification_service.list_notifications(
        db, user.id, unread_only=unread_only, page=page, size=size
    )


@router.post("/read-all", response_model=MessageOut, summary="Mark every notification as read")
def mark_all_read(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
) -> dict:
    count = notification_service.mark_all_read(db, user.id)
    return {"message": f"{count} notification(s) marked as read."}


@router.post(
    "/{notification_id}/read",
    response_model=NotificationOut,
    summary="Mark one notification as read or unread",
)
def mark_notification_read(
    notification_id: int,
    payload: NotificationReadIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_active_user),
) -> NotificationOut:
    return notification_service.mark_read(
        db, user.id, notification_id, payload.is_read
    )
