"""Complaint workflow, notifications, AI predictions, and audit trail."""

from datetime import datetime
from typing import Optional

from geoalchemy2 import Geometry
from geoalchemy2.elements import WKBElement
from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.enums import (
    AssignmentStatus,
    ComplaintStatus,
    ImageKind,
    Priority,
    ServiceType,
)
from app.db.base import Base
from app.models.common import TimestampMixin


class ComplaintCategory(TimestampMixin, Base):
    __tablename__ = "complaint_categories"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    code: Mapped[str] = mapped_column(String(60), nullable=False, unique=True, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    service_type: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
        default=ServiceType.GENERAL.value,
        index=True,
    )
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    default_department_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("departments.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    default_severity: Mapped[int] = mapped_column(Integer, nullable=False, default=3)
    sla_hours: Mapped[int] = mapped_column(Integer, nullable=False, default=72)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    complaints: Mapped[list["Complaint"]] = relationship(back_populates="category")
    department = relationship("Department")


class Complaint(TimestampMixin, Base):
    __tablename__ = "complaints"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    public_id: Mapped[str] = mapped_column(
        String(30, collation="C"),
        nullable=False,
        unique=True,
        index=True,
    )
    citizen_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("citizens.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    created_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    category_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("complaint_categories.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    service_type: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
        default=ServiceType.GENERAL.value,
        index=True,
    )
    issue_type: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    address: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    location: Mapped[Optional[WKBElement]] = mapped_column(
        Geometry("POINT", srid=4326),
        nullable=True,
    )
    status: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
        default=ComplaintStatus.SUBMITTED.value,
        index=True,
    )
    priority: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default=Priority.MEDIUM.value,
        index=True,
    )
    priority_score: Mapped[int] = mapped_column(Integer, nullable=False, default=50)
    severity: Mapped[int] = mapped_column(Integer, nullable=False, default=3)
    department_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("departments.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    ward_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("wards.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    assigned_officer_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("officers.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    sla_deadline: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        index=True,
    )
    resolved_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    closed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    resolution_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    ai_summary: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    cached_ai: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)

    category: Mapped[Optional["ComplaintCategory"]] = relationship(
        back_populates="complaints"
    )
    citizen = relationship("Citizen")
    created_by = relationship("User", foreign_keys=[created_by_user_id])
    department = relationship("Department")
    ward = relationship("Ward")
    assigned_officer: Mapped[Optional["Officer"]] = relationship(
        foreign_keys=[assigned_officer_id]
    )
    images: Mapped[list["ComplaintImage"]] = relationship(
        back_populates="complaint",
        cascade="all, delete-orphan",
        order_by="ComplaintImage.id.asc()",
    )
    status_history: Mapped[list["ComplaintStatusHistory"]] = relationship(
        back_populates="complaint",
        cascade="all, delete-orphan",
        order_by="ComplaintStatusHistory.id.asc()",
    )
    assignments: Mapped[list["Assignment"]] = relationship(
        back_populates="complaint",
        cascade="all, delete-orphan",
        order_by="Assignment.id.asc()",
    )
    evidence: Mapped[list["CompletionEvidence"]] = relationship(
        back_populates="complaint",
        cascade="all, delete-orphan",
        order_by="CompletionEvidence.id.asc()",
    )
    ai_predictions: Mapped[list["AIPrediction"]] = relationship(
        back_populates="complaint",
        cascade="all, delete-orphan",
        order_by="AIPrediction.id.asc()",
    )


class ComplaintImage(TimestampMixin, Base):
    __tablename__ = "complaint_images"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    complaint_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("complaints.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    safety_report_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("safety_reports.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    storage_path: Mapped[str] = mapped_column(String(500), nullable=False)
    original_name: Mapped[str] = mapped_column(String(255), nullable=False)
    content_type: Mapped[str] = mapped_column(String(80), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    kind: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default=ImageKind.REPORT.value,
        index=True,
    )
    uploaded_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    complaint: Mapped[Optional["Complaint"]] = relationship(back_populates="images")
    safety_report = relationship("SafetyReport", back_populates="images")


class ComplaintStatusHistory(Base):
    __tablename__ = "complaint_status_history"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    complaint_id: Mapped[int] = mapped_column(
        ForeignKey("complaints.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    from_status: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    to_status: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    actor_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True,
    )

    complaint: Mapped["Complaint"] = relationship(back_populates="status_history")
    actor = relationship("User")


class Assignment(TimestampMixin, Base):
    __tablename__ = "assignments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    complaint_id: Mapped[int] = mapped_column(
        ForeignKey("complaints.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    officer_id: Mapped[int] = mapped_column(
        ForeignKey("officers.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    assigned_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default=AssignmentStatus.PENDING.value,
        index=True,
    )
    note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    rejection_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    responded_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    complaint: Mapped["Complaint"] = relationship(back_populates="assignments")
    officer = relationship("Officer")
    assigned_by = relationship("User")


class CompletionEvidence(Base):
    __tablename__ = "completion_evidence"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    complaint_id: Mapped[int] = mapped_column(
        ForeignKey("complaints.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    assignment_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("assignments.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    officer_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("officers.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    image_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("complaint_images.id", ondelete="SET NULL"),
        nullable=True,
    )
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    complaint: Mapped["Complaint"] = relationship(back_populates="evidence")
    image = relationship("ComplaintImage")


class AIPrediction(Base):
    __tablename__ = "ai_predictions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    complaint_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("complaints.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    image_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("complaint_images.id", ondelete="SET NULL"),
        nullable=True,
    )
    provider: Mapped[str] = mapped_column(String(40), nullable=False, default="rule_based")
    model_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    predicted_category: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    predicted_issue_type: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    severity: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    suggested_priority: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    confidence: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    explanation: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    raw: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True,
    )

    complaint: Mapped[Optional["Complaint"]] = relationship(
        back_populates="ai_predictions"
    )


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(String(40), nullable=False, default="complaint")
    link: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    is_read: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True,
    )

    user = relationship("User")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    actor_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    action: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    entity_type: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    entity_id: Mapped[Optional[str]] = mapped_column(String(60), nullable=True, index=True)
    details: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    ip_address: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True,
    )

    actor = relationship("User")
