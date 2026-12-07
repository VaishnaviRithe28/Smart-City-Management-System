from datetime import datetime, timezone

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.security import hash_password, verify_password
from app.models.citizen import Citizen
from app.models.user import User
from app.schemas.auth import ChangePasswordIn, LoginIn, UserRegisterIn
from app.schemas.auth import UserRole


def _find_existing_user(db: Session, email: str, username: str) -> None:
    existing = db.scalar(
        select(User).where(
            or_(
                User.email == email,
                User.username == username,
            )
        )
    )
    if existing is None:
        return
    if existing.email == email:
        raise AppError(409, "An account with this email already exists.")
    raise AppError(409, "An account with this username already exists.")


def register_citizen(db: Session, payload: UserRegisterIn) -> User:
    _find_existing_user(db, payload.email, payload.username)

    user = User(
        email=payload.email,
        username=payload.username,
        full_name=payload.full_name,
        hashed_password=hash_password(payload.password),
        role=UserRole.CITIZEN.value,
        is_active=True,
        is_verified=False,
        must_change_password=False,
    )
    db.add(user)
    db.flush()

    citizen = Citizen(user_id=user.id)
    db.add(citizen)

    db.commit()
    db.refresh(user)
    return user


def authenticate_user(db: Session, payload: LoginIn) -> User | None:
    user = db.scalar(select(User).where(User.email == payload.email))
    if user is None or not verify_password(payload.password, user.hashed_password):
        return None
    return user


def mark_login(db: Session, user: User) -> None:
    user.last_login_at = datetime.now(timezone.utc)
    db.add(user)
    db.commit()
    db.refresh(user)


def change_password(db: Session, user: User, payload: ChangePasswordIn) -> None:
    if not verify_password(payload.current_password, user.hashed_password):
        raise AppError(400, "Current password is incorrect.")

    if verify_password(payload.new_password, user.hashed_password):
        raise AppError(400, "New password must be different from the current password.")

    user.hashed_password = hash_password(payload.new_password)
    user.must_change_password = False
    db.add(user)
    db.commit()
    db.refresh(user)
