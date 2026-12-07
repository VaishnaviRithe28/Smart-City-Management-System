from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field, field_validator


class StreetLightOut(BaseModel):
    id: int
    asset_code: str
    pole_number: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    ward_id: Optional[int] = None
    ward_name: Optional[str] = None
    department_id: Optional[int] = None
    department_name: Optional[str] = None
    lamp_type: Optional[str] = None
    status: str
    last_inspected_at: Optional[datetime] = None
    is_demo: bool = False
    updated_at: Optional[datetime] = None


class StreetLightListOut(BaseModel):
    items: list[StreetLightOut]
    total: int
    page: int
    size: int


class StreetLightUpdateIn(BaseModel):
    status: Optional[str] = Field(default=None, pattern="^(working|faulty|maintenance|retired)$")
    lamp_type: Optional[str] = Field(default=None, max_length=60)
    pole_number: Optional[str] = Field(default=None, max_length=60)
    last_inspected_at: Optional[datetime] = None
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)


class GardenOut(BaseModel):
    id: int
    name: str
    code: str
    description: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    ward_id: Optional[int] = None
    ward_name: Optional[str] = None
    department_id: Optional[int] = None
    department_name: Optional[str] = None
    area_sqm: Optional[float] = None
    facilities: dict = Field(default_factory=dict)
    asset_count: int = 0
    is_demo: bool = False


class GardenListOut(BaseModel):
    items: list[GardenOut]
    total: int
    page: int
    size: int


class GardenUpdateIn(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    description: Optional[str] = None
    area_sqm: Optional[float] = Field(default=None, ge=0)
    facilities: Optional[dict] = None

    @field_validator("name")
    @classmethod
    def normalize_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return " ".join(value.strip().split())


class CivicAssetOut(BaseModel):
    id: int
    name: str
    code: str
    asset_type: str
    description: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    ward_id: Optional[int] = None
    ward_name: Optional[str] = None
    department_id: Optional[int] = None
    department_name: Optional[str] = None
    garden_id: Optional[int] = None
    garden_name: Optional[str] = None
    condition: str
    is_demo: bool = False


class CivicAssetListOut(BaseModel):
    items: list[CivicAssetOut]
    total: int
    page: int
    size: int


class CivicAssetUpdateIn(BaseModel):
    condition: Optional[str] = Field(
        default=None, pattern="^(good|fair|damaged|out_of_service)$"
    )
    description: Optional[str] = None
