"""Women safety reports and SOS events.

Safety reports are deliberately separate from civic complaints: they have their
own privacy rules and are never included in officer task optimisation.
"""

from datetime import datetime
from typing import Optional

from geoalchemy2 import Geometry
from geoalchemy2.elements import WKBElement
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.enums import SafetyReportStatus, SOSStatus
from app.db.base import Base
from app.models.common import TimestampMixin


class SafetyReport(TimestampMixin, Base):
    __tablename__ = "safety_reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    public_id: Mapped[str] = mapped_column(String(30), nullable=False, unique=True, index=True)
    reporter_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    category: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    location: Mapped[Optional[WKBElement]] = mapped_column(
        Geometry("POINT", srid=4326), nullable=True
    )
    address: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
        default=SafetyReportStatus.REPORTED.value,
        index=True,
    )
    is_anonymous: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    resolved_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    images: Mapped[list["ComplaintImage"]] = relationship(
        back_populates="safety_report", cascade="all, delete-orphan"
    )
    reporter = relationship("User")


class SOSEvent(TimestampMixin, Base):
    __tablename__ = "sos_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    public_id: Mapped[str] = mapped_column(String(30), nullable=False, unique=True, index=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    location: Mapped[Optional[WKBElement]] = mapped_column(
        Geometry("POINT", srid=4326), nullable=True
    )
    address: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
        default=SOSStatus.ACTIVE.value,
        index=True,
    )
    message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    acknowledged_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    acknowledged_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    resolved_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    admin_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    contact_ack_deadline_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    contact_escalated_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    contact_alerts: Mapped[list["SOSContactAlert"]] = relationship(
        back_populates="event", cascade="all, delete-orphan", order_by="SOSContactAlert.id"
    )
    user = relationship("User", foreign_keys=[user_id])
    acknowledged_by = relationship("User", foreign_keys=[acknowledged_by_user_id])


class SOSContactAlert(TimestampMixin, Base):
    """Per-contact SMS delivery and acknowledgement record for an SOS."""

    __tablename__ = "sos_contact_alerts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    event_id: Mapped[int] = mapped_column(
        ForeignKey("sos_events.id", ondelete="CASCADE"), nullable=False, index=True
    )
    contact_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("emergency_contacts.id", ondelete="SET NULL"), nullable=True, index=True
    )
    contact_name: Mapped[str] = mapped_column(String(100), nullable=False)
    phone: Mapped[str] = mapped_column(String(20), nullable=False)
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    sms_status: Mapped[str] = mapped_column(String(24), nullable=False, default="pending", index=True)
    provider_request_id: Mapped[Optional[str]] = mapped_column(String(120), nullable=True, index=True)
    sent_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    delivered_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    acknowledged_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    response: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    event = relationship("SOSEvent", back_populates="contact_alerts")
    contact = relationship("EmergencyContact")
