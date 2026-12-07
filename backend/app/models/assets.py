"""Civic assets, street lights, gardens, and parking infrastructure."""

from datetime import datetime
from decimal import Decimal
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
    Numeric,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.enums import AssetType, ParkingDataSource
from app.db.base import Base
from app.models.common import TimestampMixin


class Garden(TimestampMixin, Base):
    __tablename__ = "gardens"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    code: Mapped[str] = mapped_column(String(40), nullable=False, unique=True, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    location: Mapped[Optional[WKBElement]] = mapped_column(
        Geometry("POINT", srid=4326), nullable=True
    )
    ward_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("wards.id", ondelete="SET NULL"), nullable=True, index=True
    )
    department_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("departments.id", ondelete="SET NULL"), nullable=True, index=True
    )
    area_sqm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    facilities: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True, default=dict)
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    assets: Mapped[list["CivicAsset"]] = relationship(back_populates="garden")


class StreetLight(TimestampMixin, Base):
    __tablename__ = "street_lights"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    asset_code: Mapped[str] = mapped_column(
        String(40), nullable=False, unique=True, index=True
    )
    pole_number: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    location: Mapped[Optional[WKBElement]] = mapped_column(
        Geometry("POINT", srid=4326), nullable=True
    )
    ward_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("wards.id", ondelete="SET NULL"), nullable=True, index=True
    )
    department_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("departments.id", ondelete="SET NULL"), nullable=True, index=True
    )
    lamp_type: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    status: Mapped[str] = mapped_column(
        String(30), nullable=False, default="working", index=True
    )
    last_inspected_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class CivicAsset(TimestampMixin, Base):
    __tablename__ = "civic_assets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    asset_type: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
        default=AssetType.OTHER.value,
        index=True,
    )
    code: Mapped[str] = mapped_column(String(50), nullable=False, unique=True, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    location: Mapped[Optional[WKBElement]] = mapped_column(
        Geometry("POINT", srid=4326), nullable=True
    )
    ward_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("wards.id", ondelete="SET NULL"), nullable=True, index=True
    )
    department_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("departments.id", ondelete="SET NULL"), nullable=True, index=True
    )
    garden_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("gardens.id", ondelete="SET NULL"), nullable=True, index=True
    )
    condition: Mapped[str] = mapped_column(
        String(30), nullable=False, default="good", index=True
    )
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    garden: Mapped[Optional["Garden"]] = relationship(back_populates="assets")


class ParkingZone(TimestampMixin, Base):
    __tablename__ = "parking_zones"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    code: Mapped[str] = mapped_column(String(40), nullable=False, unique=True, index=True)
    address: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    location: Mapped[Optional[WKBElement]] = mapped_column(
        Geometry("POINT", srid=4326), nullable=True
    )
    boundary: Mapped[Optional[WKBElement]] = mapped_column(
        Geometry("POLYGON", srid=4326), nullable=True
    )
    capacity: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    occupied_spaces: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    data_source: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
        default=ParkingDataSource.MANUAL.value,
        index=True,
    )
    hourly_rate: Mapped[Optional[Decimal]] = mapped_column(
        Numeric(8, 2), nullable=True
    )
    last_updated_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    observations: Mapped[list["ParkingObservation"]] = relationship(
        back_populates="zone", cascade="all, delete-orphan"
    )


class ParkingObservation(Base):
    __tablename__ = "parking_observations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    zone_id: Mapped[int] = mapped_column(
        ForeignKey("parking_zones.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    image_path: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    detected_vehicles: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    occupancy_estimate: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    source: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
        default=ParkingDataSource.COMPUTER_VISION.value,
    )
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        index=True,
    )

    zone: Mapped["ParkingZone"] = relationship(back_populates="observations")
