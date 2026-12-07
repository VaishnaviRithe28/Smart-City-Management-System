from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_active_user, get_db
from app.core.config import settings
from app.core.security import create_access_token
from app.models.user import User
from app.schemas.auth import (
    ChangePasswordIn,
    LoginIn,
    MessageOut,
    TokenOut,
    UserOut,
    UserRegisterIn,
)
from app.services import auth_service


router = APIRouter(prefix="/auth", tags=["authentication"])


@router.post(
    "/register",
    response_model=UserOut,
    status_code=status.HTTP_201_CREATED,
    summary="Register a citizen account",
)
def register(
    payload: UserRegisterIn,
    db: Session = Depends(get_db),
) -> User:
    return auth_service.register_citizen(db, payload)


@router.post(
    "/login",
    response_model=TokenOut,
    summary="Log in and receive a JWT access token",
)
def login(
    payload: LoginIn,
    db: Session = Depends(get_db),
) -> TokenOut:
    user = auth_service.authenticate_user(db, payload)
    if user is None:
        from fastapi import HTTPException

        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email or password is incorrect.",
        )

    auth_service.mark_login(db, user)
    token = create_access_token(subject=user.id, role=user.role)
    return TokenOut(
        access_token=token,
        token_type="bearer",
        expires_in=settings.access_token_expire_minutes * 60,
        user=UserOut.model_validate(user),
    )


@router.get(
    "/me",
    response_model=UserOut,
    summary="Get the authenticated user",
)
def me(current_user: User = Depends(get_current_active_user)) -> User:
    return current_user


@router.post(
    "/change-password",
    response_model=MessageOut,
    summary="Change the authenticated user's password",
)
def change_password(
    payload: ChangePasswordIn,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
) -> MessageOut:
    auth_service.change_password(db, current_user, payload)
    return MessageOut(message="Password changed successfully.")
