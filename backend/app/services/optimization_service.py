"""Officer assignment optimization.

This module compares a classical Hungarian baseline with a small QAOA
demonstration on a bounded subproblem. It is intentionally honest:

* Classical optimization runs on the full selected problem.
* QAOA runs only on a tiny subproblem whose binary variable count is bounded by
  ``settings.qaoa_max_qubits``.
* The comparison reports feasibility, objective cost, coverage, and runtime.
  It never claims QAOA always wins.

Women Safety SOS events and safety reports are separate workflows and are never
included. Safety-service complaints are also excluded from this civic officer
optimization.
"""

from __future__ import annotations

import math
import time
from datetime import datetime, timezone
from typing import Any

from geoalchemy2.shape import to_shape
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.core.enums import (
    ACTIVE_COMPLAINT_STATUSES,
    ComplaintStatus,
    OptimizationAlgorithm,
    OptimizationRunStatus,
    ServiceType,
)
from app.core.errors import AppError
from app.models.complaint import Complaint
from app.models.department import Department
from app.models.officer import Officer
from app.models.optimization import OptimizationRun
from app.models.user import User
from app.schemas.optimization import OptimizationRunCreateIn
from app.services.audit_service import record_audit

PRIORITY_WEIGHT = {
    "critical": 0,
    "high": 12,
    "medium": 28,
    "low": 42,
}
SAFETY_DEPARTMENT_CODE = "DEMO-WS"


def _lat_lon(geometry) -> tuple[float | None, float | None]:
    if geometry is None:
        return None, None
    try:
        point = to_shape(geometry)
    except Exception:  # pragma: no cover - defensive
        return None, None
    return float(point.y), float(point.x)


def _distance_km(a: tuple[float | None, float | None], b: tuple[float | None, float | None]) -> float | None:
    lat1, lon1 = a
    lat2, lon2 = b
    if None in (lat1, lon1, lat2, lon2):
        return None
    # Haversine distance; good enough for city-scale assignment costs.
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    value = (
        math.sin(dphi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    )
    return round(2 * r * math.asin(min(1.0, math.sqrt(value))), 3)


def _active_counts(db: Session, officer_ids: list[int]) -> dict[int, int]:
    if not officer_ids:
        return {}
    rows = db.execute(
        select(Complaint.assigned_officer_id, func.count())
        .where(
            Complaint.assigned_officer_id.in_(officer_ids),
            Complaint.status.in_(ACTIVE_COMPLAINT_STATUSES),
        )
        .group_by(Complaint.assigned_officer_id)
    ).all()
    return {int(officer_id): int(count) for officer_id, count in rows if officer_id is not None}


def _candidate_complaints(db: Session, limit: int) -> list[Complaint]:
    stmt = (
        select(Complaint)
        .options(
            selectinload(Complaint.department),
            selectinload(Complaint.category),
        )
        .where(
            Complaint.status == ComplaintStatus.PENDING_ASSIGNMENT.value,
            Complaint.service_type != ServiceType.SAFETY.value,
        )
        .order_by(
            Complaint.priority_score.desc(),
            Complaint.created_at.asc(),
            Complaint.id.asc(),
        )
        .limit(limit)
    )
    return list(db.scalars(stmt).all())


def _available_officers(db: Session, limit: int) -> list[dict[str, Any]]:
    stmt = (
        select(Officer)
        .options(selectinload(Officer.user), selectinload(Officer.department))
        .join(User, User.id == Officer.user_id)
        .join(Department, Department.id == Officer.department_id)
        .where(
            User.is_active.is_(True),
            Officer.is_available.is_(True),
            Department.is_active.is_(True),
            Department.code != SAFETY_DEPARTMENT_CODE,
        )
        .order_by(Officer.id.asc())
        .limit(limit)
    )
    officers = list(db.scalars(stmt).all())
    counts = _active_counts(db, [officer.id for officer in officers])

    result: list[dict[str, Any]] = []
    for officer in officers:
        active = counts.get(officer.id, 0)
        remaining = max(0, int(officer.max_active_assignments) - active)
        if remaining <= 0:
            continue
        result.append(
            {
                "id": officer.id,
                "name": officer.user.full_name if officer.user else "Officer",
                "employee_code": officer.employee_code,
                "department_id": officer.department_id,
                "department_name": officer.department.name if officer.department else None,
                "department_code": officer.department.code if officer.department else None,
                "active_assignments": active,
                "remaining_capacity": remaining,
                "location": _lat_lon(officer.last_known_location),
                "skills": officer.skills or {},
            }
        )
    return result


def _assignment_cost(complaint: Complaint, officer: dict[str, Any]) -> tuple[float, float | None, list[str]]:
    reasons: list[str] = []
    cost = 0.0

    priority_cost = float(PRIORITY_WEIGHT.get(complaint.priority, 24))
    cost += priority_cost
    reasons.append(f"priority {complaint.priority} (+{priority_cost:.0f})")

    severity_cost = float(max(0, 6 - int(complaint.severity or 3)) * 4)
    cost += severity_cost
    reasons.append(f"severity {complaint.severity}/5 (+{severity_cost:.0f})")

    distance_km = _distance_km(_lat_lon(complaint.location), officer["location"])
    if distance_km is None:
        distance_cost = 18.0
        reasons.append("distance unknown (+18)")
    else:
        distance_cost = min(40.0, distance_km * 4.0)
        reasons.append(f"distance {distance_km:.2f} km (+{distance_cost:.1f})")
    cost += distance_cost

    if complaint.department_id and officer["department_id"] == complaint.department_id:
        reasons.append("department match (-18)")
        cost -= 18.0
    elif complaint.department_id:
        reasons.append("different department (+10)")
        cost += 10.0

    workload_cost = min(20.0, float(officer["active_assignments"]) * 2.5)
    cost += workload_cost
    reasons.append(f"current workload {officer['active_assignments']} (+{workload_cost:.1f})")

    skills = officer.get("skills") or {}
    service_skill = skills.get(complaint.service_type)
    if service_skill is True or service_skill == "true":
        reasons.append("service skill match (-6)")
        cost -= 6.0

    return round(cost, 3), distance_km, reasons


def _build_cost_matrix(
    complaints: list[Complaint],
    officers: list[dict[str, Any]],
    *,
    slots: list[dict[str, Any]] | None = None,
) -> tuple[list[list[float]], list[dict[str, Any]], list[list[dict[str, Any]]]]:
    if slots is None:
        slots = _officer_slots(officers, one_per_officer=False)

    matrix: list[list[float]] = []
    details: list[list[dict[str, Any]]] = []
    for complaint in complaints:
        row: list[float] = []
        detail_row: list[dict[str, Any]] = []
        for officer in slots:
            cost, distance_km, reasons = _assignment_cost(complaint, officer)
            row.append(cost)
            detail_row.append(
                {
                    "cost": cost,
                    "distance_km": distance_km,
                    "reasons": reasons,
                }
            )
        matrix.append(row)
        details.append(detail_row)
    return matrix, slots, details


def _assignment_payload(complaint: Complaint, officer: dict[str, Any], detail: dict[str, Any]) -> dict[str, Any]:
    return {
        "complaint_id": complaint.id,
        "complaint_public_id": complaint.public_id,
        "complaint_title": complaint.title,
        "priority": complaint.priority,
        "priority_score": complaint.priority_score,
        "service_type": complaint.service_type,
        "officer_id": officer["id"],
        "officer_name": officer["name"],
        "officer_employee_code": officer["employee_code"],
        "department_name": officer.get("department_name"),
        "cost": detail["cost"],
        "distance_km": detail.get("distance_km"),
        "reasons": detail.get("reasons", []),
    }


def _classical_solve(complaints: list[Complaint], officers: list[dict[str, Any]]) -> dict[str, Any]:
    started = time.perf_counter()
    matrix, slots, details = _build_cost_matrix(complaints, officers)
    problem = {
        "complaints_considered": len(complaints),
        "officers_considered": len(officers),
        "capacity_slots": len(slots),
    }

    if not complaints:
        return {
            "algorithm": OptimizationAlgorithm.CLASSICAL.value,
            "status": "ok",
            "feasible": True,
            "objective_cost": 0.0,
            "assignments": [],
            "assigned_count": 0,
            "unassigned_complaint_ids": [],
            "runtime_ms": round((time.perf_counter() - started) * 1000, 2),
            "problem": problem,
            "notes": ["No pending civic complaints require assignment."],
            "error": None,
        }
    if not slots:
        return {
            "algorithm": OptimizationAlgorithm.CLASSICAL.value,
            "status": "ok",
            "feasible": True,
            "objective_cost": 0.0,
            "assignments": [],
            "assigned_count": 0,
            "unassigned_complaint_ids": [c.id for c in complaints],
            "runtime_ms": round((time.perf_counter() - started) * 1000, 2),
            "problem": problem,
            "notes": ["No available officer capacity was found."],
            "error": None,
        }

    try:
        import numpy as np
        from scipy.optimize import linear_sum_assignment
    except Exception as exc:  # pragma: no cover - dependency expected
        return {
            "algorithm": OptimizationAlgorithm.CLASSICAL.value,
            "status": "unavailable",
            "feasible": False,
            "objective_cost": None,
            "assignments": [],
            "assigned_count": 0,
            "unassigned_complaint_ids": [c.id for c in complaints],
            "runtime_ms": round((time.perf_counter() - started) * 1000, 2),
            "problem": problem,
            "notes": [],
            "error": f"Classical solver unavailable ({type(exc).__name__}).",
        }

    cost_array = np.array(matrix, dtype=float)
    row_ind, col_ind = linear_sum_assignment(cost_array)

    used_complaints: set[int] = set()
    used_slots: set[int] = set()
    assignments: list[dict[str, Any]] = []
    objective = 0.0
    for row, col in zip(row_ind.tolist(), col_ind.tolist()):
        if row >= len(complaints) or col >= len(slots):
            continue
        complaint = complaints[row]
        officer = slots[col]
        detail = details[row][col]
        assignments.append(_assignment_payload(complaint, officer, detail))
        objective += float(detail["cost"])
        used_complaints.add(complaint.id)
        used_slots.add(col)

    unassigned = [c.id for c in complaints if c.id not in used_complaints]
    return {
        "algorithm": OptimizationAlgorithm.CLASSICAL.value,
        "status": "ok",
        "feasible": True,
        "objective_cost": round(objective, 3),
        "assignments": assignments,
        "assigned_count": len(assignments),
        "unassigned_complaint_ids": unassigned,
        "runtime_ms": round((time.perf_counter() - started) * 1000, 2),
        "problem": problem,
        "notes": [
            "Classical baseline uses scipy Hungarian assignment on the full selected problem.",
            "Cost is lower-is-better and combines priority, severity, distance, department match, and workload.",
        ],
        "error": None,
    }


def _officer_slots(officers: list[dict[str, Any]], *, one_per_officer: bool = False) -> list[dict[str, Any]]:
    slots: list[dict[str, Any]] = []
    for officer in officers:
        capacity = 1 if one_per_officer else int(officer["remaining_capacity"])
        for slot_index in range(max(0, capacity)):
            slots.append({**officer, "_slot": slot_index})
    return slots


def _select_qaoa_subproblem(
    complaints: list[Complaint],
    officers: list[dict[str, Any]],
    max_qubits: int,
) -> tuple[list[Complaint], list[dict[str, Any]], str | None]:
    if max_qubits < 1:
        return [], [], "QAOA subproblem requires at least 1 qubit."

    # QAOA demo uses one slot per officer to keep the subproblem small and clear.
    slots = _officer_slots(officers, one_per_officer=True)
    if not complaints or not slots:
        return [], [], "No complaint/officer pair fits within the configured qubit limit."

    # Choose the largest rectangular subproblem with n*m <= max_qubits.
    best: tuple[int, int] | None = None
    max_n = min(len(complaints), max_qubits)
    max_m = min(len(slots), max_qubits)
    for n in range(1, max_n + 1):
        for m in range(1, max_m + 1):
            if n * m > max_qubits:
                continue
            candidate = (n, m)
            if best is None:
                best = candidate
                continue
            # Prefer more variables, then more complaints, then more slots.
            if (n * m, n, m) > (best[0] * best[1], best[0], best[1]):
                best = candidate

    if best is None:
        return [], [], "No complaint/officer pair fits within the configured qubit limit."

    n, m = best
    return complaints[:n], slots[:m], None


def _decode_qaoa_bitstring(bitstring: str, n: int, m: int) -> list[tuple[int, int]]:
    # Qiskit bitstrings are often returned with qubit 0 at the rightmost position.
    bits = [int(b) for b in bitstring[::-1]]
    pairs: list[tuple[int, int]] = []
    for i in range(n):
        for j in range(m):
            idx = i * m + j
            if idx < len(bits) and bits[idx] == 1:
                pairs.append((i, j))
    return pairs


def _qaoa_solve(complaints: list[Complaint], officers: list[dict[str, Any]]) -> dict[str, Any]:
    started = time.perf_counter()
    configured_qubits = getattr(settings, "qaoa_max_qubits", 8)
    max_qubits = 8 if configured_qubits is None else int(configured_qubits)
    sub_complaints, sub_slots, reason = _select_qaoa_subproblem(complaints, officers, max_qubits)
    problem = {
        "complaints_considered": len(complaints),
        "officers_considered": len(officers),
        "subproblem_complaints": len(sub_complaints),
        "subproblem_officers": len({s["id"] for s in sub_slots}),
        "max_qubits": max_qubits,
    }

    if reason:
        return {
            "algorithm": OptimizationAlgorithm.QAOA.value,
            "status": "skipped",
            "feasible": False,
            "objective_cost": None,
            "assignments": [],
            "assigned_count": 0,
            "unassigned_complaint_ids": [c.id for c in complaints],
            "runtime_ms": round((time.perf_counter() - started) * 1000, 2),
            "problem": problem,
            "notes": ["QAOA is demonstrated only on a small bounded subproblem."],
            "error": reason,
        }

    matrix, slots, details = _build_cost_matrix(sub_complaints, officers, slots=sub_slots)
    n, m = len(sub_complaints), len(slots)
    num_vars = n * m
    problem["qubits_used"] = num_vars

    try:
        import numpy as np
        from qiskit.quantum_info import SparsePauliOp
        from qiskit.primitives import StatevectorSampler
        from qiskit_algorithms import QAOA
        from qiskit_algorithms.optimizers import COBYLA
    except Exception as exc:  # pragma: no cover - depends on local install
        return {
            "algorithm": OptimizationAlgorithm.QAOA.value,
            "status": "unavailable",
            "feasible": False,
            "objective_cost": None,
            "assignments": [],
            "assigned_count": 0,
            "unassigned_complaint_ids": [c.id for c in complaints],
            "runtime_ms": round((time.perf_counter() - started) * 1000, 2),
            "problem": problem,
            "notes": ["QAOA dependencies are not available in this environment."],
            "error": f"QAOA unavailable ({type(exc).__name__}).",
        }

    # QUBO: minimize sum cost*x + A*row_constraints + B*col_constraints.
    # x_{i,j} is 1 when complaint i assigned to officer slot j.
    max_cost = max((max(row) for row in matrix), default=1.0)
    min_cost = min((min(row) for row in matrix), default=0.0)
    penalty = max(10.0, (max_cost - min_cost) + 10.0)

    linear = np.zeros(num_vars, dtype=float)
    quadratic: dict[tuple[int, int], float] = {}

    def var(i: int, j: int) -> int:
        return i * m + j

    def add_quadratic(a: int, b: int, value: float) -> None:
        if a == b:
            linear[a] += value
            return
        lo, hi = (a, b) if a < b else (b, a)
        quadratic[(lo, hi)] = quadratic.get((lo, hi), 0.0) + value

    # Objective costs.
    for i in range(n):
        for j in range(m):
            linear[var(i, j)] += float(matrix[i][j])

    # Each complaint assigned to at most/exactly? we use exactly-one soft constraint
    # by (sum_j x_ij - 1)^2 = -sum_j x_ij + sum_{j!=k} x_ij*x_ik + 1
    for i in range(n):
        vars_i = [var(i, j) for j in range(m)]
        for v in vars_i:
            linear[v] += penalty * (-1.0)
        for a_idx in range(len(vars_i)):
            for b_idx in range(a_idx + 1, len(vars_i)):
                add_quadratic(vars_i[a_idx], vars_i[b_idx], penalty * 2.0)

    # Each officer slot gets at most one complaint: penalty * sum_{i<k} x_ij*x_kj
    for j in range(m):
        vars_j = [var(i, j) for i in range(n)]
        for a_idx in range(len(vars_j)):
            for b_idx in range(a_idx + 1, len(vars_j)):
                add_quadratic(vars_j[a_idx], vars_j[b_idx], penalty * 2.0)

    # Convert QUBO (x in {0,1}) to Ising/SparsePauliOp (z in {-1,1}, x=(1-z)/2).
    pauli_terms: dict[str, float] = {}

    def add_pauli(label: str, coeff: float) -> None:
        if abs(coeff) < 1e-12:
            return
        pauli_terms[label] = pauli_terms.get(label, 0.0) + coeff
        if abs(pauli_terms[label]) < 1e-12:
            del pauli_terms[label]

    identity = "I" * num_vars

    def pauli_label(indices: tuple[int, ...]) -> str:
        # Qiskit label order is qubit n-1 ... 0, so qubit 0 is the rightmost char.
        chars = ["I"] * num_vars
        for index in indices:
            chars[num_vars - 1 - index] = "Z"
        return "".join(chars)

    constant = 0.0
    for i, coeff in enumerate(linear):
        constant += coeff / 2.0
        add_pauli(pauli_label((i,)), -coeff / 2.0)

    for (a, b), coeff in quadratic.items():
        constant += coeff / 4.0
        add_pauli(pauli_label((a,)), -coeff / 4.0)
        add_pauli(pauli_label((b,)), -coeff / 4.0)
        add_pauli(pauli_label((a, b)), coeff / 4.0)

    add_pauli(identity, constant)
    operators = list(pauli_terms.items()) or [(identity, 0.0)]

    try:
        hamiltonian = SparsePauliOp.from_list(operators)
        sampler = StatevectorSampler()
        optimizer = COBYLA(maxiter=12)
        qaoa = QAOA(sampler=sampler, optimizer=optimizer, reps=1)
        result = qaoa.compute_minimum_eigenvalue(hamiltonian)
        bitstring = None
        best_measurement = getattr(result, "best_measurement", None)
        if isinstance(best_measurement, dict):
            bitstring = best_measurement.get("bitstring")
            if bitstring is None and best_measurement.get("state") is not None:
                state = best_measurement["state"]
                if isinstance(state, int):
                    bitstring = format(state, f"0{num_vars}b")
                else:
                    bitstring = str(state)

        if not bitstring:
            eigenstate = getattr(result, "eigenstate", None)
            if isinstance(eigenstate, dict) and eigenstate:
                # Keys are bitstrings; pick the most probable.
                bitstring = max(eigenstate.items(), key=lambda item: item[1])[0]

        if not bitstring:
            bitstring = "0" * num_vars

        # Normalize length/padding defensively.
        bitstring = "".join(ch for ch in str(bitstring) if ch in "01")
        if len(bitstring) < num_vars:
            bitstring = bitstring.zfill(num_vars)
        if len(bitstring) > num_vars:
            bitstring = bitstring[-num_vars:]

        pairs = _decode_qaoa_bitstring(bitstring, n, m)
    except Exception as exc:  # pragma: no cover - depends on local install
        return {
            "algorithm": OptimizationAlgorithm.QAOA.value,
            "status": "failed",
            "feasible": False,
            "objective_cost": None,
            "assignments": [],
            "assigned_count": 0,
            "unassigned_complaint_ids": [c.id for c in complaints],
            "runtime_ms": round((time.perf_counter() - started) * 1000, 2),
            "problem": problem,
            "notes": ["QAOA failed; classical baseline remains authoritative for this run."],
            "error": f"QAOA execution failed ({type(exc).__name__}: {exc})",
        }

    # Decode while enforcing feasibility (one per complaint, one per officer slot).
    used_rows: set[int] = set()
    used_cols: set[int] = set()
    assignments: list[dict[str, Any]] = []
    objective = 0.0
    for i, j in pairs:
        if i in used_rows or j in used_cols:
            continue
        complaint = sub_complaints[i]
        officer = slots[j]
        detail = details[i][j]
        assignments.append(_assignment_payload(complaint, officer, detail))
        objective += float(detail["cost"])
        used_rows.add(i)
        used_cols.add(j)

    # If QAOA returned an infeasible/empty solution, greedily repair the subproblem
    # so the comparison is still meaningful and clearly marked.
    repaired = False
    if len(assignments) < min(n, m):
        repaired = True
        remaining_rows = [i for i in range(n) if i not in used_rows]
        remaining_cols = [j for j in range(m) if j not in used_cols]
        # Greedy by lowest cost among remaining pairs.
        candidates = []
        for i in remaining_rows:
            for j in remaining_cols:
                candidates.append((details[i][j]["cost"], i, j))
        candidates.sort(key=lambda item: item[0])
        for cost, i, j in candidates:
            if i in used_rows or j in used_cols:
                continue
            complaint = sub_complaints[i]
            officer = slots[j]
            detail = details[i][j]
            assignments.append(_assignment_payload(complaint, officer, detail))
            objective += float(detail["cost"])
            used_rows.add(i)
            used_cols.add(j)

    unassigned = [c.id for c in complaints if c.id not in {a["complaint_id"] for a in assignments}]
    notes = [
        "QAOA ran on a bounded subproblem only; classical baseline covers the full selected problem.",
        f"Subproblem used {num_vars} binary variables (limit {max_qubits}).",
        "Lower objective cost is better; QAOA is not guaranteed to outperform the classical baseline.",
    ]
    if repaired:
        notes.append("QAOA output was repaired greedily to satisfy assignment constraints for comparison.")

    return {
        "algorithm": OptimizationAlgorithm.QAOA.value,
        "status": "ok",
        "feasible": True,
        "objective_cost": round(objective, 3),
        "assignments": assignments,
        "assigned_count": len(assignments),
        "unassigned_complaint_ids": unassigned,
        "runtime_ms": round((time.perf_counter() - started) * 1000, 2),
        "problem": problem,
        "notes": notes,
        "error": None,
    }


def _compare(classical: dict[str, Any], qaoa: dict[str, Any] | None) -> dict[str, Any]:
    if not qaoa:
        return {
            "winner": "classical",
            "summary": "Classical baseline ran; QAOA was not requested.",
            "classical_objective": classical.get("objective_cost"),
            "qaoa_objective": None,
            "same_assignment_count": None,
            "classical_runtime_ms": classical.get("runtime_ms"),
            "qaoa_runtime_ms": None,
        }

    classical_obj = classical.get("objective_cost")
    qaoa_obj = qaoa.get("objective_cost")
    classical_pairs = {
        (a["complaint_id"], a["officer_id"]) for a in classical.get("assignments", [])
    }
    qaoa_pairs = {(a["complaint_id"], a["officer_id"]) for a in qaoa.get("assignments", [])}
    same = len(classical_pairs & qaoa_pairs)

    winner = None
    if qaoa.get("status") != "ok":
        winner = "classical" if classical.get("status") == "ok" else None
        summary = "QAOA did not produce a comparable solution; the classical baseline remains the reference."
    elif classical.get("status") != "ok":
        winner = "qaoa"
        summary = "Classical solver was unavailable; QAOA produced the only solution."
    elif classical_obj is None or qaoa_obj is None:
        summary = "Comparison is incomplete because an objective value is missing."
    elif qaoa_obj < classical_obj:
        winner = "qaoa"
        summary = "QAOA achieved a lower objective on its bounded subproblem. This does not mean QAOA always wins."
    elif classical_obj < qaoa_obj:
        winner = "classical"
        summary = "Classical baseline achieved a lower objective. QAOA did not win on this run."
    else:
        winner = "tie"
        summary = "Both solvers produced the same objective value on the compared assignments."

    return {
        "winner": winner,
        "summary": summary,
        "classical_objective": classical_obj,
        "qaoa_objective": qaoa_obj,
        "same_assignment_count": same,
        "classical_runtime_ms": classical.get("runtime_ms"),
        "qaoa_runtime_ms": qaoa.get("runtime_ms"),
    }


def serialize_run(run: OptimizationRun) -> dict[str, Any]:
    return {
        "id": run.id,
        "status": run.status,
        "algorithm": run.algorithm,
        "problem_size": run.problem_size,
        "parameters": run.parameters or {},
        "classical_result": run.classical_result,
        "qaoa_result": run.qaoa_result,
        "comparison": run.comparison,
        "error": run.error,
        "created_by_user_id": run.created_by_user_id,
        "created_at": run.created_at,
        "completed_at": run.completed_at,
    }


def create_run(db: Session, user: User, payload: OptimizationRunCreateIn) -> dict[str, Any]:
    run = OptimizationRun(
        status=OptimizationRunStatus.RUNNING.value,
        algorithm=(
            OptimizationAlgorithm.BOTH.value
            if payload.include_qaoa
            else OptimizationAlgorithm.CLASSICAL.value
        ),
        problem_size=0,
        parameters=payload.model_dump(),
        created_by_user_id=user.id,
        created_at=datetime.now(timezone.utc),
    )
    db.add(run)
    db.commit()
    db.refresh(run)

    try:
        complaints = _candidate_complaints(db, payload.max_complaints)
        officers = _available_officers(db, payload.max_officers)
        run.problem_size = len(complaints) + len(officers)

        classical = _classical_solve(complaints, officers)
        qaoa = _qaoa_solve(complaints, officers) if payload.include_qaoa else None
        comparison = _compare(classical, qaoa)

        run.classical_result = classical
        run.qaoa_result = qaoa
        run.comparison = comparison
        run.status = OptimizationRunStatus.COMPLETED.value
        run.completed_at = datetime.now(timezone.utc)
        run.error = None

        record_audit(
            db,
            actor_user_id=user.id,
            action="optimization.run",
            entity_type="optimization_run",
            entity_id=run.id,
            details={
                "algorithm": run.algorithm,
                "complaints": len(complaints),
                "officers": len(officers),
                "winner": comparison.get("winner"),
            },
        )
        db.commit()
        db.refresh(run)
    except Exception as exc:  # pragma: no cover - defensive
        db.rollback()
        fresh = db.get(OptimizationRun, run.id)
        if fresh is not None:
            fresh.status = OptimizationRunStatus.FAILED.value
            fresh.error = f"{type(exc).__name__}: {exc}"
            fresh.completed_at = datetime.now(timezone.utc)
            db.commit()
            db.refresh(fresh)
            return serialize_run(fresh)
        raise

    return serialize_run(run)


def list_runs(db: Session, *, page: int = 1, size: int = 20) -> dict[str, Any]:
    query = select(OptimizationRun).order_by(OptimizationRun.created_at.desc(), OptimizationRun.id.desc())
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    items = list(db.scalars(query.offset((page - 1) * size).limit(size)).all())
    return {
        "items": [serialize_run(item) for item in items],
        "total": total,
        "page": page,
        "size": size,
    }


def get_run(db: Session, run_id: int) -> dict[str, Any]:
    run = db.get(OptimizationRun, run_id)
    if run is None:
        raise AppError(404, "Optimization run not found.")
    return serialize_run(run)
