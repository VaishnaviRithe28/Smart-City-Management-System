"""In-app notifications."""

from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models.complaint import Notification


def create_notification(
    db: Session,
    *,
    user_id: int | None,
    title: str,
    message: str,
    category: str = "complaint",
    link: str | None = None,
) -> Notification | None:
    if user_id is None:
        return None
    notification = Notification(
        user_id=user_id,
        title=title,
        message=message,
        category=category,
        link=link,
    )
    db.add(notification)
    db.flush()
    return notification


def list_notifications(
    db: Session,
    user_id: int,
    *,
    unread_only: bool = False,
    page: int = 1,
    size: int = 20,
) -> dict:
    query = select(Notification).where(Notification.user_id == user_id)
    if unread_only:
        query = query.where(Notification.is_read.is_(False))

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    unread = (
        db.scalar(
            select(func.count())
            .select_from(Notification)
            .where(
                Notification.user_id == user_id,
                Notification.is_read.is_(False),
            )
        )
        or 0
    )
    items = list(
        db.scalars(
            query.order_by(Notification.created_at.desc(), Notification.id.desc())
            .offset((page - 1) * size)
            .limit(size)
        ).all()
    )
    return {"items": items, "total": total, "unread": unread}


def mark_read(db: Session, user_id: int, notification_id: int, is_read: bool) -> Notification:
    notification = db.get(Notification, notification_id)
    if notification is None or notification.user_id != user_id:
        raise AppError(404, "Notification not found.")
    notification.is_read = is_read
    db.add(notification)
    db.commit()
    db.refresh(notification)
    return notification


def mark_all_read(db: Session, user_id: int) -> int:
    notifications = list(
        db.scalars(
            select(Notification).where(
                Notification.user_id == user_id,
                Notification.is_read.is_(False),
            )
        ).all()
    )
    for notification in notifications:
        notification.is_read = True
        db.add(notification)
    db.commit()
    return len(notifications)
