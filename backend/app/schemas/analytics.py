from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class AnalyticsOverviewOut(BaseModel):
    generated_at: datetime
    complaints: dict[str, Any] = Field(default_factory=dict)
    assets: dict[str, Any] = Field(default_factory=dict)
    officers: dict[str, Any] = Field(default_factory=dict)
    safety: dict[str, Any] = Field(default_factory=dict)
    ai: dict[str, Any] = Field(default_factory=dict)
    optimization: dict[str, Any] = Field(default_factory=dict)
    recent_activity: list[dict[str, Any]] = Field(default_factory=list)


class AuditLogOut(BaseModel):
    id: int
    actor_user_id: int | None = None
    actor_name: str | None = None
    action: str
    entity_type: str
    entity_id: str | None = None
    details: dict[str, Any] = Field(default_factory=dict)
    ip_address: str | None = None
    created_at: datetime


class AuditLogListOut(BaseModel):
    items: list[AuditLogOut]
    total: int
    page: int
    size: int


class AIPredictionListOut(BaseModel):
    items: list[dict[str, Any]]
    total: int
    page: int
    size: int
