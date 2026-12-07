from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field, field_validator, model_validator

from app.core.enums import ComplaintStatus, ImageKind, ServiceType


class ComplaintCreateIn(BaseModel):
    service_type: ServiceType
    issue_type: Optional[str] = Field(default=None, max_length=120)
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(min_length=5, max_length=5000)
    address: Optional[str] = Field(default=None, max_length=500)
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)

    @field_validator("title", "description")
    @classmethod
    def normalize_text(cls, value: str) -> str:
        cleaned = " ".join(value.strip().split())
        if not cleaned:
            raise ValueError("This field must not be blank.")
        return cleaned

    @field_validator("issue_type", "address")
    @classmethod
    def normalize_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = " ".join(value.strip().split())
        return cleaned or None

    @model_validator(mode="after")
    def validate_coordinates(self) -> "ComplaintCreateIn":
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Latitude and longitude must be supplied together.")
        return self


class ComplaintStatusUpdateIn(BaseModel):
    status: ComplaintStatus
    note: Optional[str] = Field(default=None, max_length=2000)


class ComplaintAssignIn(BaseModel):
    officer_id: int = Field(gt=0)
    note: Optional[str] = Field(default=None, max_length=1000)


class AssignmentResponseIn(BaseModel):
    accept: bool
    reason: Optional[str] = Field(default=None, max_length=1000)


class EvidenceCreateIn(BaseModel):
    description: Optional[str] = Field(default=None, max_length=1000)


class ComplaintCategoryOut(BaseModel):
    id: int
    code: str
    name: str
    service_type: str
    description: Optional[str] = None
    default_severity: int
    sla_hours: int


class ComplaintStatusUpdateIn(BaseModel):
    status: ComplaintStatus
    note: Optional[str] = Field(default=None, max_length=2000)


class ComplaintImageOut(BaseModel):
    id: int
    kind: str
    original_name: str
    content_type: str
    size_bytes: int
    url: str


class ComplaintHistoryOut(BaseModel):
    id: int
    from_status: Optional[str] = None
    to_status: str
    note: Optional[str] = None
    actor_name: Optional[str] = None
    created_at: datetime


class OfficerBriefOut(BaseModel):
    id: int
    user_id: int
    full_name: str
    employee_code: str
    department_id: int
    department_name: Optional[str] = None


class AIPredictionOut(BaseModel):
    id: int
    provider: str
    model_name: Optional[str] = None
    predicted_category: Optional[str] = None
    predicted_issue_type: Optional[str] = None
    severity: Optional[int] = None
    suggested_priority: Optional[str] = None
    confidence: float
    explanation: Optional[str] = None
    created_at: datetime


class ComplaintOut(BaseModel):
    id: int
    public_id: str
    service_type: str
    category_id: Optional[int] = None
    department_id: Optional[int] = None
    department_name: Optional[str] = None
    ward_id: Optional[int] = None
    issue_type: Optional[str] = None
    title: str
    description: str
    address: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    status: str
    priority: str
    priority_score: int
    severity: int
    sla_deadline: Optional[datetime] = None
    is_overdue: bool = False
    created_at: datetime
    updated_at: datetime
    resolved_at: Optional[datetime] = None
    closed_at: Optional[datetime] = None
    resolution_notes: Optional[str] = None
    ai_summary: Optional[str] = None
    citizen_name: Optional[str] = None
    citizen_email: Optional[str] = None
    category: Optional[ComplaintCategoryOut] = None
    assigned_officer: Optional[OfficerBriefOut] = None
    images: list[ComplaintImageOut] = []
    status_history: list[ComplaintHistoryOut] = []
    ai_prediction: Optional[AIPredictionOut] = None


class ComplaintListOut(BaseModel):
    items: list[ComplaintOut]
    total: int
    page: int
    size: int


class ComplaintSummaryOut(BaseModel):
    total: int
    submitted: int
    pending: int
    in_progress: int
    resolved: int
    high_priority: int
    active: int = 0
    pending_assignment: int = 0
    verification_pending: int = 0
    escalated: int = 0
    overdue: int = 0
    unread_notifications: int
    recent: list[ComplaintOut]


class EvidenceOut(BaseModel):
    id: int
    complaint_id: int
    description: Optional[str] = None
    image: Optional[ComplaintImageOut] = None
    created_at: datetime


class ImageKindIn(BaseModel):
    kind: ImageKind = ImageKind.REPORT


class ServiceTypeIn(BaseModel):
    service_type: ServiceType
