"""Shared enumerations for the urban operating system.

Keeping these in one module avoids circular imports between models and schemas
and guarantees that API validation, database defaults, and UI labels agree.
"""

from enum import Enum


class ServiceType(str, Enum):
    STREET_LIGHT = "street_light"
    GARDEN = "garden"
    PARKING = "parking"
    SAFETY = "safety"
    GENERAL = "general"


class ComplaintStatus(str, Enum):
    SUBMITTED = "submitted"
    AI_PROCESSING = "ai_processing"
    PENDING_ASSIGNMENT = "pending_assignment"
    ASSIGNED = "assigned"
    ACCEPTED = "accepted"
    IN_PROGRESS = "in_progress"
    REJECTED = "rejected"
    RESOLVED = "resolved"
    VERIFICATION_PENDING = "verification_pending"
    CLOSED = "closed"
    ESCALATED = "escalated"


ACTIVE_COMPLAINT_STATUSES = {
    ComplaintStatus.SUBMITTED.value,
    ComplaintStatus.AI_PROCESSING.value,
    ComplaintStatus.PENDING_ASSIGNMENT.value,
    ComplaintStatus.ASSIGNED.value,
    ComplaintStatus.ACCEPTED.value,
    ComplaintStatus.IN_PROGRESS.value,
    ComplaintStatus.VERIFICATION_PENDING.value,
    ComplaintStatus.ESCALATED.value,
}


class Priority(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class AssignmentStatus(str, Enum):
    PENDING = "pending"
    ACCEPTED = "accepted"
    REJECTED = "rejected"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


class SafetyReportStatus(str, Enum):
    REPORTED = "reported"
    UNDER_REVIEW = "under_review"
    RESOLVED = "resolved"


class SOSStatus(str, Enum):
    ACTIVE = "active"
    ACKNOWLEDGED = "acknowledged"
    RESOLVED = "resolved"
    CANCELLED = "cancelled"


class AssetType(str, Enum):
    STREET_LIGHT = "street_light"
    GARDEN = "garden"
    PARKING = "parking"
    PLAYGROUND = "playground"
    BENCH = "bench"
    OTHER = "other"


class ImageKind(str, Enum):
    REPORT = "report"
    EVIDENCE = "evidence"
    SAFETY = "safety"


class ParkingDataSource(str, Enum):
    MANUAL = "manual"
    DEMO = "demo"
    COMPUTER_VISION = "computer_vision"


class OptimizationAlgorithm(str, Enum):
    CLASSICAL = "classical"
    QAOA = "qaoa"
    BOTH = "both"


class OptimizationRunStatus(str, Enum):
    PENDING = "pending"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
