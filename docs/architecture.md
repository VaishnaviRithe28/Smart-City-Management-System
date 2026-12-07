# Architecture

This project uses a local Windows full-stack architecture without Docker, Compose,
Kubernetes, or any container tooling.

## Layers

- **Frontend:** React 19 + Vite, Tailwind CSS, React Router, Axios, Recharts, Lucide, and
  Leaflet/React-Leaflet with OpenStreetMap tiles.
- **Backend:** FastAPI + Pydantic v2, SQLAlchemy 2, Alembic, JWT (python-jose), bcrypt.
- **Database:** PostgreSQL 19 with PostGIS (10 spatial indexes).
- **Storage:** local filesystem behind a storage abstraction (S3/MinIO-ready).
- **AI:** hybrid rule/keyword classifier (always on), OpenCV quality analysis, optional
  local YOLO object detection, optional server-side LLM fallback.
- **Optimization:** SciPy Hungarian classical baseline and Qiskit QAOA simulation for a
  bounded subproblem, reported side by side.

## Request flow

1. The React SPA calls the FastAPI app at `/api/*` with a JWT bearer token.
2. FastAPI dependencies resolve the current user, enforce RBAC, and open a scoped DB
   session.
3. Services apply business rules and ownership scoping; routers return Pydantic models.
4. Images are fetched through authenticated endpoints and rendered via blob object URLs
   (`AuthImage`, `SafetyImage`), never through unauthenticated static paths.

## Shared data model

All four civic modules (street lights, gardens, parking, general) share one complaint
workflow, one assignment model, and one status-transition map. The complaint workflow is:

```
submitted → ai_processing → pending_assignment → assigned → accepted
         → in_progress → resolved → verification_pending → closed
```

with `rejected` and `escalated` as side states. Citizens never change status; officers act
only on their own assignments; admins assign, verify, close, and escalate.

## Women Safety boundary

Women Safety is a first-class but **isolated** domain:

- `safety_reports` and `sos_events` are separate models with their own status lifecycles.
- SOS is a dedicated emergency workflow, not a complaint status.
- Safety incidents are never included in officer assignment optimization.
- Exact SOS/report coordinates and reporter identity are only returned to authorized
  Women Safety Cell members (department `DEMO-WS`) or admins. Aggregate analytics expose
  counts only.
- The GIS overview intentionally excludes safety reports and SOS events.

## AI and priority

- `app/ai/taxonomy.py` defines service categories and keywords.
- `app/ai/classifier.py` is the hybrid classifier: deterministic rules first, optional
  vision signals, then an optional LLM fallback only under low confidence.
- `app/ai/priority.py` is a transparent weighted scoring engine for priority and SLA.
- Every prediction is persisted in `ai_predictions` with provider, model, confidence, and
  explanation. `GET /api/ai/status` reports optional-service availability without secrets.

## Optimization

- `app/services/optimization_service.py` builds a cost matrix from pending civic complaints
  and available officers (priority, severity, distance, department match, workload,
  skills).
- Classical: SciPy `linear_sum_assignment` over the full problem.
- Quantum: Qiskit QAOA on a subproblem bounded by `QAOA_MAX_QUBITS`; infeasible bitstrings
  are greedily repaired and marked.
- The result reports both objectives, timing, and an honest winner (`classical`, `qaoa`,
  or `tie`). No claim is made that QAOA always wins.

## Database revisions

- `0001_foundation` — identity, RBAC, and base tables.
- `600b9e4ebd57_phase2_complaint_workflow_and_urban_` — the full civic/complaint/asset/
  safety/optimization/audit schema and spatial indexes.
