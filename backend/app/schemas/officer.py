from typing import Optional

from pydantic import BaseModel, Field


class OfficerOut(BaseModel):
    id: int
    user_id: int
    full_name: str
    email: str
    employee_code: str
    department_id: int
    department_name: Optional[str] = None
    ward_id: Optional[int] = None
    phone: Optional[str] = None
    skills: dict = Field(default_factory=dict)
    is_available: bool
    max_active_assignments: int
    active_assignments: int = 0


class OfficerListOut(BaseModel):
    items: list[OfficerOut]
    total: int
    page: int
    size: int


class OfficerAvailabilityIn(BaseModel):
    is_available: bool


class OfficerAdminPatchIn(BaseModel):
    is_available: Optional[bool] = None
    max_active_assignments: Optional[int] = Field(default=None, ge=1, le=100)
    phone: Optional[str] = Field(default=None, max_length=30)
    skills: Optional[dict] = None


class DepartmentOut(BaseModel):
    id: int
    name: str
    code: str
    description: Optional[str] = None
    is_active: bool = True


class DepartmentCreateIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    code: str = Field(min_length=2, max_length=30, pattern=r"^[A-Za-z0-9_-]+$")
    description: Optional[str] = Field(default=None, max_length=1000)
    is_active: bool = True


class DepartmentPatchIn(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    description: Optional[str] = Field(default=None, max_length=1000)
    is_active: Optional[bool] = None


class DepartmentDetailOut(DepartmentOut):
    officer_count: int = 0
    active_officer_count: int = 0
