from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel, Field


class OptimizationRunCreateIn(BaseModel):
    max_complaints: int = Field(default=20, ge=1, le=100)
    max_officers: int = Field(default=20, ge=1, le=100)
    include_qaoa: bool = True


class OptimizationAssignmentOut(BaseModel):
    complaint_id: int
    complaint_public_id: str
    complaint_title: str
    priority: str
    priority_score: int
    service_type: str
    officer_id: int
    officer_name: str
    officer_employee_code: str
    department_name: Optional[str] = None
    cost: float
    distance_km: Optional[float] = None
    reasons: list[str] = Field(default_factory=list)


class OptimizationResultOut(BaseModel):
    algorithm: str
    status: str
    feasible: bool
    objective_cost: Optional[float] = None
    assignments: list[OptimizationAssignmentOut] = Field(default_factory=list)
    assigned_count: int = 0
    unassigned_complaint_ids: list[int] = Field(default_factory=list)
    runtime_ms: Optional[float] = None
    problem: dict[str, Any] = Field(default_factory=dict)
    notes: list[str] = Field(default_factory=list)
    error: Optional[str] = None


class OptimizationComparisonOut(BaseModel):
    winner: Optional[str] = None
    summary: str
    classical_objective: Optional[float] = None
    qaoa_objective: Optional[float] = None
    same_assignment_count: Optional[int] = None
    classical_runtime_ms: Optional[float] = None
    qaoa_runtime_ms: Optional[float] = None


class OptimizationRunOut(BaseModel):
    id: int
    status: str
    algorithm: str
    problem_size: int
    parameters: dict[str, Any] = Field(default_factory=dict)
    classical_result: Optional[dict[str, Any]] = None
    qaoa_result: Optional[dict[str, Any]] = None
    comparison: Optional[dict[str, Any]] = None
    error: Optional[str] = None
    created_by_user_id: Optional[int] = None
    created_at: datetime
    completed_at: Optional[datetime] = None


class OptimizationRunListOut(BaseModel):
    items: list[OptimizationRunOut]
    total: int
    page: int
    size: int
