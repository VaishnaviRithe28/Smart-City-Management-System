from typing import Optional

from geoalchemy2 import Geometry
from geoalchemy2.elements import WKBElement
from sqlalchemy import Boolean, ForeignKey, Integer, JSON, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.common import TimestampMixin


class Officer(TimestampMixin, Base):
    __tablename__ = "officers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    department_id: Mapped[int] = mapped_column(
        ForeignKey("departments.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    ward_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("wards.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    employee_code: Mapped[str] = mapped_column(
        String(40),
        nullable=False,
        unique=True,
        index=True,
    )
    phone: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    skills: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    is_available: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    max_active_assignments: Mapped[int] = mapped_column(Integer, nullable=False, default=8)
    last_known_location: Mapped[Optional[WKBElement]] = mapped_column(
        Geometry("POINT", srid=4326),
        nullable=True,
    )

    user: Mapped["User"] = relationship(back_populates="officer_profile")
    department: Mapped["Department"] = relationship(back_populates="officers")
    ward: Mapped[Optional["Ward"]] = relationship(back_populates="officers")
