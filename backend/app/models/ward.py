from typing import Optional

from geoalchemy2 import Geometry
from geoalchemy2.elements import WKBElement
from sqlalchemy import Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.common import TimestampMixin


class Ward(TimestampMixin, Base):
    __tablename__ = "wards"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False, unique=True, index=True)
    code: Mapped[str] = mapped_column(String(30), nullable=False, unique=True, index=True)
    geom: Mapped[Optional[WKBElement]] = mapped_column(
        Geometry("MULTIPOLYGON", srid=4326),
        nullable=True,
    )

    citizens: Mapped[list["Citizen"]] = relationship(back_populates="ward")
    officers: Mapped[list["Officer"]] = relationship(back_populates="ward")
