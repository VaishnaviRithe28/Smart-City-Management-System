from collections.abc import Callable
from typing import Any

from fastapi import Depends

from app.api.deps import get_current_active_user
from app.schemas.auth import UserRole


def require_roles(*allowed_roles: UserRole) -> Callable[..., Any]:
    """Return a FastAPI dependency that permits only the listed roles."""

    def _require_roles(user: Any = Depends(get_current_active_user)) -> Any:
        if user.role not in {role.value for role in allowed_roles}:
            from fastapi import HTTPException, status

            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to use this resource.",
            )
        return user

    return _require_roles


require_admin = require_roles(UserRole.ADMIN)
require_officer = require_roles(UserRole.OFFICER)
require_citizen = require_roles(UserRole.CITIZEN)
require_admin_or_officer = require_roles(UserRole.ADMIN, UserRole.OFFICER)
