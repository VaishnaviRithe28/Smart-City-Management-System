from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class MapFeatureOut(BaseModel):
    id: str
    layer: str
    title: str
    subtitle: Optional[str] = None
    detail: Optional[str] = None
    latitude: float
    longitude: float
    tone: str = "teal"
    status: Optional[str] = None
    is_demo: bool = False


class MapWardOut(BaseModel):
    id: int
    name: str
    code: str
    rings: list[list[list[float]]] = Field(default_factory=list)


class MapLayerSummaryOut(BaseModel):
    key: str
    label: str
    count: int
    tone: str


class GisOverviewOut(BaseModel):
    generated_at: datetime
    center: dict[str, float]
    features: list[MapFeatureOut]
    layers: list[MapLayerSummaryOut]
    wards: list[MapWardOut]
    complaint_summary: dict
    notices: list[str] = Field(default_factory=list)
