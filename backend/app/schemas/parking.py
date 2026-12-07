from datetime import datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, Field, field_validator


class ParkingZoneOut(BaseModel):
    id: int
    name: str
    code: str
    address: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    capacity: int
    occupied_spaces: int
    available_spaces: int
    occupancy_rate: float
    data_source: str
    hourly_rate: Optional[Decimal] = None
    last_updated_at: Optional[datetime] = None
    is_active: bool = True
    is_demo: bool = False
    distance_m: Optional[float] = None


class ParkingZoneListOut(BaseModel):
    items: list[ParkingZoneOut]
    total: int


class ParkingZoneCreateIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    code: str = Field(min_length=2, max_length=40, pattern=r"^[A-Za-z0-9_-]+$")
    address: Optional[str] = None
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    capacity: int = Field(default=0, ge=0, le=100000)
    occupied_spaces: int = Field(default=0, ge=0, le=100000)
    hourly_rate: Optional[Decimal] = Field(default=None, ge=0)
    data_source: str = Field(default="manual", pattern="^(manual|demo|computer_vision)$")

    @field_validator("name")
    @classmethod
    def normalize_name(cls, value: str) -> str:
        return " ".join(value.strip().split())


class ParkingZoneUpdateIn(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    address: Optional[str] = None
    capacity: Optional[int] = Field(default=None, ge=0, le=100000)
    hourly_rate: Optional[Decimal] = Field(default=None, ge=0)
    is_active: Optional[bool] = None
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)


class ParkingOccupancyIn(BaseModel):
    occupied_spaces: int = Field(ge=0)
    data_source: str = Field(default="manual", pattern="^(manual|demo|computer_vision)$")
    notes: Optional[str] = Field(default=None, max_length=1000)
    detected_vehicles: Optional[int] = Field(default=None, ge=0)


class ParkingObservationCreateIn(BaseModel):
    detected_vehicles: int = Field(default=0, ge=0)
    occupancy_estimate: Optional[float] = Field(default=None, ge=0, le=1)
    notes: Optional[str] = Field(default=None, max_length=1000)
    source: str = Field(default="computer_vision", pattern="^(manual|demo|computer_vision)$")


class ParkingObservationOut(BaseModel):
    id: int
    zone_id: int
    detected_vehicles: int
    occupancy_estimate: float
    source: str
    notes: Optional[str] = None
    created_at: datetime


class ParkingDetectionOut(BaseModel):
    label: str
    confidence: float
    box: list[float] = Field(default_factory=list)


class ParkingImageAnalysisOut(BaseModel):
    zone_id: int
    zone_name: str
    capacity: int
    available: bool
    status: str
    reason: Optional[str] = None
    model_name: Optional[str] = None
    detected_vehicles: int = 0
    vehicle_counts: dict[str, int] = Field(default_factory=dict)
    detections: list[ParkingDetectionOut] = Field(default_factory=list)
    quality: dict = Field(default_factory=dict)
    summary: str = ""
    applied: bool = False
    observation: Optional[ParkingObservationOut] = None
    zone: ParkingZoneOut
