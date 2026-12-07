"""Import all models so Alembic and SQLAlchemy metadata can discover them."""

from app.models.assets import (
    CivicAsset,
    Garden,
    ParkingObservation,
    ParkingZone,
    StreetLight,
)
from app.models.citizen import Citizen
from app.models.complaint import (
    AIPrediction,
    Assignment,
    AuditLog,
    Complaint,
    ComplaintCategory,
    ComplaintImage,
    ComplaintStatusHistory,
    CompletionEvidence,
    Notification,
)
from app.models.department import Department
from app.models.emergency_contact import EmergencyContact
from app.models.officer import Officer
from app.models.optimization import OptimizationRun
from app.models.safety import SafetyReport, SOSContactAlert, SOSEvent
from app.models.user import User
from app.models.ward import Ward

__all__ = [
    "AIPrediction",
    "Assignment",
    "AuditLog",
    "Citizen",
    "CivicAsset",
    "Complaint",
    "ComplaintCategory",
    "ComplaintImage",
    "ComplaintStatusHistory",
    "CompletionEvidence",
    "Department",
    "EmergencyContact",
    "Garden",
    "Notification",
    "Officer",
    "OptimizationRun",
    "ParkingObservation",
    "ParkingZone",
    "SafetyReport",
    "SOSContactAlert",
    "SOSEvent",
    "StreetLight",
    "User",
    "Ward",
]
