"""Quantum and classical assignment optimisation runs."""

from datetime import datetime
from typing import Optional

from sqlalchemy import DateTime, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.enums import OptimizationAlgorithm, OptimizationRunStatus
from app.db.base import Base


class OptimizationRun(Base):
    __tablename__ = "optimization_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default=OptimizationRunStatus.PENDING.value,
        index=True,
    )
    algorithm: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default=OptimizationAlgorithm.BOTH.value,
        index=True,
    )
    problem_size: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    parameters: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    classical_result: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    qaoa_result: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    comparison: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow, index=True
    )
    completed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    created_by = relationship("User")
