"""Read-only aggregate analytics for the admin command center.

All figures are computed from the database. No demo values are invented here.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.enums import ACTIVE_COMPLAINT_STATUSES
from app.models.assets import CivicAsset, Garden, ParkingZone, StreetLight
from app.models.complaint import AIPrediction, AuditLog, Complaint
from app.models.department import Department
from app.models.officer import Officer
from app.models.optimization import OptimizationRun
from app.models.safety import SOSEvent, SafetyReport
from app.models.user import User


def _counts(db: Session, model, column) -> dict[str, int]:
    rows = db.execute(
        select(column, func.count()).select_from(model).group_by(column)
    ).all()
    return {str(value or "unknown"): int(count) for value, count in rows}


def _scalar(db: Session, stmt) -> int:
    return int(db.scalar(stmt) or 0)


def overview(db: Session) -> dict:
    now = datetime.now(timezone.utc)
    active_statuses = list(ACTIVE_COMPLAINT_STATUSES)

    total_complaints = _scalar(db, select(func.count()).select_from(Complaint))
    overdue = _scalar(
        db,
        select(func.count())
        .select_from(Complaint)
        .where(
            Complaint.status.in_(active_statuses),
            Complaint.sla_deadline.is_not(None),
            Complaint.sla_deadline < now,
        ),
    )
    active_complaints = _scalar(
        db,
        select(func.count())
        .select_from(Complaint)
        .where(Complaint.status.in_(active_statuses)),
    )

    avg_resolution = db.scalar(
        select(
            func.avg(
                func.extract("epoch", Complaint.resolved_at - Complaint.created_at)
            )
        ).where(Complaint.resolved_at.is_not(None))
    )
    avg_resolution_hours = (
        round(float(avg_resolution) / 3600.0, 2) if avg_resolution is not None else None
    )

    department_rows = db.execute(
        select(Department.name, func.count(Complaint.id))
        .join(Complaint, Complaint.department_id == Department.id)
        .group_by(Department.name)
        .order_by(func.count(Complaint.id).desc())
    ).all()

    # 14-day complaint trend.
    start = (now - timedelta(days=13)).date()
    trend_rows = db.execute(
        select(
            func.date(Complaint.created_at).label("day"),
            func.count(Complaint.id),
        )
        .where(func.date(Complaint.created_at) >= start)
        .group_by("day")
        .order_by("day")
    ).all()
    trend_map = {str(day): int(count) for day, count in trend_rows}
    trend = []
    for offset in range(14):
        day = start + timedelta(days=offset)
        trend.append({"date": day.isoformat(), "count": trend_map.get(day.isoformat(), 0)})

    lights_by_status = _counts(db, StreetLight, StreetLight.status)
    assets_by_condition = _counts(db, CivicAsset, CivicAsset.condition)
    parking_capacity = _scalar(db, select(func.coalesce(func.sum(ParkingZone.capacity), 0)))
    parking_occupied = _scalar(
        db, select(func.coalesce(func.sum(ParkingZone.occupied_spaces), 0))
    )
    occupancy_rate = (
        round((parking_occupied / parking_capacity) * 100, 1) if parking_capacity else 0.0
    )

    officers_total = _scalar(
        db,
        select(func.count())
        .select_from(Officer)
        .join(User, User.id == Officer.user_id)
        .where(User.is_active.is_(True)),
    )
    officers_available = _scalar(
        db,
        select(func.count())
        .select_from(Officer)
        .join(User, User.id == Officer.user_id)
        .where(User.is_active.is_(True), Officer.is_available.is_(True)),
    )
    active_assignments = _scalar(
        db,
        select(func.count())
        .select_from(Complaint)
        .where(
            Complaint.assigned_officer_id.is_not(None),
            Complaint.status.in_(active_statuses),
        ),
    )
    officer_departments = db.execute(
        select(Department.name, func.count(Officer.id))
        .join(Officer, Officer.department_id == Department.id)
        .join(User, User.id == Officer.user_id)
        .where(User.is_active.is_(True))
        .group_by(Department.name)
        .order_by(func.count(Officer.id).desc())
    ).all()

    ai_total = _scalar(db, select(func.count()).select_from(AIPrediction))
    ai_by_provider = _counts(db, AIPrediction, AIPrediction.provider)
    ai_avg_confidence = db.scalar(select(func.avg(AIPrediction.confidence)))

    last_run = db.scalar(
        select(OptimizationRun)
        .order_by(OptimizationRun.created_at.desc(), OptimizationRun.id.desc())
        .limit(1)
    )
    run_total = _scalar(db, select(func.count()).select_from(OptimizationRun))

    recent_audits = list(
        db.scalars(
            select(AuditLog)
            .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
            .limit(8)
        ).all()
    )

    return {
        "generated_at": now,
        "complaints": {
            "total": total_complaints,
            "active": active_complaints,
            "overdue": overdue,
            "average_resolution_hours": avg_resolution_hours,
            "by_status": _counts(db, Complaint, Complaint.status),
            "by_priority": _counts(db, Complaint, Complaint.priority),
            "by_service_type": _counts(db, Complaint, Complaint.service_type),
            "by_department": {name: int(count) for name, count in department_rows},
            "trend": trend,
        },
        "assets": {
            "street_lights": {
                "total": _scalar(db, select(func.count()).select_from(StreetLight)),
                "by_status": lights_by_status,
            },
            "gardens": _scalar(db, select(func.count()).select_from(Garden)),
            "parking": {
                "zones": _scalar(
                    db,
                    select(func.count())
                    .select_from(ParkingZone)
                    .where(ParkingZone.is_active.is_(True)),
                ),
                "capacity": parking_capacity,
                "occupied": parking_occupied,
                "occupancy_rate": occupancy_rate,
            },
            "civic_assets": {
                "total": _scalar(db, select(func.count()).select_from(CivicAsset)),
                "by_condition": assets_by_condition,
            },
        },
        "officers": {
            "total": officers_total,
            "available": officers_available,
            "active_assignments": active_assignments,
            "by_department": {name: int(count) for name, count in officer_departments},
        },
        "safety": {
            # Aggregate only. No coordinates or reporter details are exposed here.
            "reports_by_status": _counts(db, SafetyReport, SafetyReport.status),
            "sos_by_status": _counts(db, SOSEvent, SOSEvent.status),
            "active_sos": _scalar(
                db,
                select(func.count())
                .select_from(SOSEvent)
                .where(SOSEvent.status.in_(("active", "acknowledged"))),
            ),
        },
        "ai": {
            "predictions": ai_total,
            "by_provider": ai_by_provider,
            "average_confidence": (
                round(float(ai_avg_confidence), 3)
                if ai_avg_confidence is not None
                else None
            ),
        },
        "optimization": {
            "runs": run_total,
            "last_run_id": last_run.id if last_run else None,
            "last_run_status": last_run.status if last_run else None,
            "last_run_winner": (
                (last_run.comparison or {}).get("winner") if last_run else None
            ),
            "last_run_at": last_run.created_at if last_run else None,
        },
        "recent_activity": [
            {
                "id": entry.id,
                "actor_name": entry.actor.full_name if entry.actor else "System",
                "action": entry.action,
                "entity_type": entry.entity_type,
                "entity_id": entry.entity_id,
                "created_at": entry.created_at,
            }
            for entry in recent_audits
        ],
    }
