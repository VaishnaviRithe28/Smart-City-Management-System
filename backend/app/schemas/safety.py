from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.enums import SafetyReportStatus, SOSStatus


class SafetyReportCreateIn(BaseModel):
    category: str = Field(min_length=3, max_length=60)
    description: str = Field(min_length=5, max_length=5000)
    address: Optional[str] = Field(default=None, max_length=500)
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    is_anonymous: bool = False

    @field_validator("description", "category")
    @classmethod
    def normalize_text(cls, value: str) -> str:
        cleaned = " ".join(value.strip().split())
        if not cleaned:
            raise ValueError("This field must not be blank.")
        return cleaned


class SafetyReportStatusIn(BaseModel):
    status: SafetyReportStatus
    note: Optional[str] = Field(default=None, max_length=2000)


class SafetyReportImageOut(BaseModel):
    id: int
    original_name: str
    content_type: str
    size_bytes: int
    url: str


class SafetyReportOut(BaseModel):
    id: int
    public_id: str
    category: str
    description: str
    address: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    location_visible: bool = False
    status: str
    is_anonymous: bool
    reporter_name: Optional[str] = None
    created_at: datetime
    reviewed_at: Optional[datetime] = None
    resolved_at: Optional[datetime] = None
    images: list[SafetyReportImageOut] = Field(default_factory=list)


class SafetyReportListOut(BaseModel):
    items: list[SafetyReportOut]
    total: int
    page: int
    size: int


class SOSCreateIn(BaseModel):
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    address: Optional[str] = Field(default=None, max_length=500)
    message: Optional[str] = Field(default=None, max_length=1000)


class SOSNoteIn(BaseModel):
    note: Optional[str] = Field(default=None, max_length=2000)


class SOSContactAlertOut(BaseModel):
    contact_name: str
    demo_ack_url: Optional[str] = None
    demo_message_preview: Optional[str] = None
    sms_status: str
    sent_at: Optional[datetime] = None
    delivered_at: Optional[datetime] = None
    acknowledged_at: Optional[datetime] = None
    response: Optional[str] = None


class SOSOut(BaseModel):
    id: int
    public_id: str
    status: str
    message: Optional[str] = None
    address: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    location_visible: bool = False
    user_name: Optional[str] = None
    admin_notes: Optional[str] = None
    created_at: datetime
    acknowledged_at: Optional[datetime] = None
    resolved_at: Optional[datetime] = None
    contact_notifications: list["SOSContactAlertOut"] = Field(default_factory=list)
    contact_ack_deadline_at: Optional[datetime] = None
    contact_escalated_at: Optional[datetime] = None


class SOSListOut(BaseModel):
    items: list[SOSOut]
    total: int
    page: int
    size: int


class SafetyPermissionOut(BaseModel):
    can_manage: bool
    role: str
    department_name: Optional[str] = None


class EmergencyContactCreateIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    phone: str = Field(min_length=10, max_length=20)
    relationship_label: Optional[str] = Field(default=None, max_length=40)
    is_primary: bool = False
    sms_consent: bool = False

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        value = " ".join(value.strip().split())
        if not value:
            raise ValueError("Contact name cannot be blank.")
        return value

    @field_validator("phone")
    @classmethod
    def clean_phone(cls, value: str) -> str:
        cleaned = "".join(ch for ch in value if ch.isdigit() or ch == "+")
        digits = "".join(ch for ch in cleaned if ch.isdigit())
        if len(digits) < 10 or len(digits) > 15 or cleaned.count("+") > 1 or ("+" in cleaned and not cleaned.startswith("+")):
            raise ValueError("Enter a valid phone number including country code if needed.")
        return cleaned


class EmergencyContactUpdateIn(EmergencyContactCreateIn):
    pass


class EmergencyContactOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    phone: str
    relationship_label: Optional[str] = None
    is_primary: bool
    sms_consent: bool = False
    created_at: datetime


class EmergencyContactListOut(BaseModel):
    items: list[EmergencyContactOut]
    total: int
