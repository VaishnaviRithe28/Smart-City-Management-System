from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_active_user, get_db
from app.core.rbac import require_admin
from app.models.user import User
from app.schemas.auth import MessageOut, UserOut, UserRole
from app.schemas.user import AdminCreateUserIn, UserListOut, UserPatchIn
from app.services import user_service


router = APIRouter(prefix="/users", tags=["users"])


@router.get(
    "",
    response_model=UserListOut,
    summary="List users with filtering and pagination",
)
def list_users(
    role: UserRole | None = Query(default=None),
    is_active: bool | None = Query(default=None),
    search: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    size: int = Query(default=20, ge=1, le=100),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    return user_service.list_users(db, role, is_active, search, page, size)


@router.post(
    "",
    response_model=UserOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create a user account as an administrator",
)
def create_user(
    payload: AdminCreateUserIn,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> User:
    return user_service.create_user_by_admin(db, payload)


@router.get(
    "/{user_id}",
    response_model=UserOut,
    summary="Get a user by id",
)
def get_user(
    user_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
) -> User:
    if current_user.id != user_id and current_user.role != UserRole.ADMIN.value:
        from fastapi import HTTPException

        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You may only view your own account.",
        )
    return user_service.get_user(db, user_id)


@router.patch(
    "/{user_id}",
    response_model=UserOut,
    summary="Update a user account",
)
def patch_user(
    user_id: int,
    payload: UserPatchIn,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
) -> User:
    if current_user.id != user_id and current_user.role != UserRole.ADMIN.value:
        from fastapi import HTTPException

        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You may only update your own account.",
        )

    target = user_service.get_user(db, user_id)
    return user_service.patch_user(db, target, payload, current_user)


@router.delete(
    "/{user_id}",
    response_model=MessageOut,
    summary="Deactivate a user account",
)
def deactivate_user(
    user_id: int,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> MessageOut:
    target = user_service.get_user(db, user_id)
    target.is_active = False
    db.add(target)
    db.commit()
    return MessageOut(message="User deactivated.")
