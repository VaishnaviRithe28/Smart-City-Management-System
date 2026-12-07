from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.security import hash_password
from app.models.citizen import Citizen
from app.models.department import Department
from app.models.officer import Officer
from app.models.user import User
from app.schemas.auth import UserRole
from app.schemas.user import AdminCreateUserIn, UserPatchIn


def list_users(
    db: Session,
    role: UserRole | None,
    is_active: bool | None,
    search: str | None,
    page: int,
    size: int,
) -> dict:
    query = select(User)

    if role is not None:
        query = query.where(User.role == role.value)
    if is_active is not None:
        query = query.where(User.is_active.is_(is_active))
    if search:
        pattern = f"%{search.lower()}%"
        query = query.where(
            or_(
                func.lower(User.email).like(pattern),
                func.lower(User.username).like(pattern),
                func.lower(User.full_name).like(pattern),
            )
        )

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    items = list(
        db.scalars(
            query.order_by(User.id.asc()).offset((page - 1) * size).limit(size)
        ).all()
    )
    return {"items": items, "total": total, "page": page, "size": size}


def get_user(db: Session, user_id: int) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise AppError(404, "User not found.")
    return user


def create_user_by_admin(db: Session, payload: AdminCreateUserIn) -> User:
    existing = db.scalar(
        select(User).where(
            or_(User.email == payload.email, User.username == payload.username)
        )
    )
    if existing is not None:
        raise AppError(409, "Email or username is already in use.")

    if payload.role == UserRole.OFFICER:
        if not payload.department_id:
            raise AppError(400, "department_id is required for officer accounts.")
        if not payload.employee_code:
            raise AppError(400, "employee_code is required for officer accounts.")
        if db.get(Department, payload.department_id) is None:
            raise AppError(404, "Department not found.")
        duplicate_code = db.scalar(
            select(Officer).where(Officer.employee_code == payload.employee_code)
        )
        if duplicate_code is not None:
            raise AppError(409, "Employee code is already in use.")

    user = User(
        email=payload.email,
        username=payload.username,
        full_name=payload.full_name,
        hashed_password=hash_password(payload.password),
        role=payload.role.value,
        is_active=True,
        is_verified=payload.is_verified,
        must_change_password=payload.must_change_password,
    )
    db.add(user)
    db.flush()

    if payload.role == UserRole.CITIZEN:
        db.add(Citizen(user_id=user.id, phone=payload.phone))
    elif payload.role == UserRole.OFFICER:
        db.add(
            Officer(
                user_id=user.id,
                department_id=payload.department_id,
                employee_code=payload.employee_code,
                phone=payload.phone,
                skills=payload.skills or {},
                is_available=True,
                max_active_assignments=8,
            )
        )

    db.commit()
    db.refresh(user)
    return user


def patch_user(db: Session, user: User, payload: UserPatchIn, actor: User) -> User:
    data = payload.model_dump(exclude_unset=True, exclude_none=True)
    actor_is_admin = actor.role == UserRole.ADMIN.value

    admin_only_fields = {
        "role",
        "is_active",
        "is_verified",
        "must_change_password",
    }
    if not actor_is_admin and any(field in data for field in admin_only_fields):
        raise AppError(403, "Only administrators may change account privileges.")

    for field, value in data.items():
        if field == "role":
            value = value.value if hasattr(value, "value") else value
        setattr(user, field, value)

    db.add(user)
    db.commit()
    db.refresh(user)
    return user
