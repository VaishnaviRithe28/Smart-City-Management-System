# AI Powered Urban Operating System (Smart City)

A locally runnable, full-stack smart-city management platform built **without Docker**.
Citizens report civic problems, officers resolve them through a shared workflow, and
administrators run the city command center with analytics, GIS, AI-assisted triage, and a
quantum-vs-classical assignment optimizer.

The platform is a complete, functional application. Every navigation target, form, and
button is backed by a real backend endpoint. The only demo/sample content is the clearly
labelled seed data (`DEMO DATA` / `is_demo = true`) used to populate the dashboards.

No Docker, Dockerfile, docker-compose, or Kubernetes configuration is used at any phase.

---

## 1. Feature coverage

| Area | Status |
|---|---|
| JWT auth, bcrypt hashing, RBAC, forced first-login password change | ✅ |
| Shared complaint workflow (11 states) with timeline, images, evidence, assignment | ✅ |
| Four civic modules: Street Lights, Gardens, Parking, Women Safety | ✅ |
| AI hybrid complaint classifier (rules + optional ML/vision + optional LLM fallback) | ✅ |
| Transparent weighted priority engine and SLA tracking | ✅ |
| OpenCV image-quality analysis + optional local YOLO object detection | ✅ |
| Parking occupancy image analysis | ✅ |
| GIS overview with Leaflet/OpenStreetMap (privacy-safe) | ✅ |
| Classical (SciPy Hungarian) assignment baseline + Qiskit QAOA comparison | ✅ |
| Admin analytics (Recharts), audit log, AI prediction history | ✅ |
| Admin user / officer / department management, escalation & SLA queue | ✅ |
| Women Safety separate emergency SOS workflow with privacy controls | ✅ |
| Notification center | ✅ |

> There are no remaining placeholder pages except the deliberate `/forbidden` and
> `*` (not-found) routes and a generic fallback for unknown `/admin/:section` URLs.

---

## 2. Technology stack (free and open source)

- **Frontend:** React 19, Vite, Tailwind CSS, React Router, Axios, Recharts, Lucide icons,
  Leaflet + React-Leaflet (OpenStreetMap tiles).
- **Backend:** FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, python-jose JWT, bcrypt.
- **Database:** PostgreSQL 19 with PostGIS.
- **AI / ML:** scikit-learn-style hybrid rules, OpenCV (`opencv-python-headless`), optional
  Ultralytics YOLO, optional Open AI-compatible LLM (server side only).
- **Optimization:** SciPy (Hungarian algorithm) classical baseline; Qiskit +
  `qiskit-algorithms` QAOA running on a local statevector simulator.
- **Testing:** Pytest (backend), Vitest + Testing Library (frontend).
- **Storage:** local filesystem behind a storage abstraction (S3/MinIO-ready).

Nothing in the stack requires a paid service. All AI integrations degrade gracefully to
offline defaults when not configured.

---

## 3. Prerequisites

Install on Windows:

- Python 3.11
- Node.js LTS and npm
- Git
- PostgreSQL 19 with PostGIS (via Stack Builder)
- PowerShell

The development environment in this repository was verified with Node `v24.19.0`,
Python `3.11`, and PostgreSQL 19.

---

## 4. Configure environment variables

Copy `backend\.env.example` to `backend\.env` and fill in real values.

```dotenv
APP_ENV=development
API_V1_PREFIX=/api

# Dedicated least-privilege superuser used for local development
DATABASE_URL=postgresql+psycopg://urban_admin:YOUR_PASSWORD@localhost:5432/urban_os
TEST_DATABASE_URL=postgresql+psycopg://urban_admin:YOUR_PASSWORD@localhost:5432/urban_os_test

SECRET_KEY=replace-with-a-long-random-secret
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=60

CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173

STORAGE_ROOT=C:/Projects/FYP/storage
UPLOAD_DIR=C:/Projects/FYP/storage/uploads
EVIDENCE_DIR=C:/Projects/FYP/storage/evidence
DEMO_DIR=C:/Projects/FYP/storage/demos
MAX_UPLOAD_SIZE_MB=10

# Optional AI integrations — leave disabled for fully offline operation
LLM_API_KEY=
LLM_PROVIDER=none
LLM_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-4o-mini
LLM_TIMEOUT_SECONDS=12
LLM_MIN_RULE_CONFIDENCE=0.6
YOLO_MODEL_PATH=
YOLO_CONFIDENCE=0.35

# Maximum number of qubits the QAOA subproblem may use
QAOA_MAX_QUBITS=6
```

Frontend API base URL lives in `frontend\.env`:

```dotenv
VITE_API_BASE_URL=http://localhost:8000
```

> **Secret safety:** API keys (LLM) and model paths stay on the backend. The browser only
> ever talks to the FastAPI app; no secret is exposed to the frontend bundle.

---

## 5. Create the databases and enable PostGIS

The project uses a dedicated `urban_admin` role rather than the default `postgres`
superuser. Create the role and databases once (run as the `postgres` superuser):

```powershell
$env:PGPASSWORD = 'YOUR_POSTGRES_PASSWORD'
$psql = 'C:\Program Files\PostgreSQL\19\bin\psql.exe'

# Create the application role and grant superuser for local dev (needed to install PostGIS)
& $psql -U postgres -h localhost -p 5432 -d postgres -c "CREATE ROLE urban_admin WITH LOGIN SUPERUSER PASSWORD 'YOUR_PASSWORD';"

# Create application and test databases owned by urban_admin
& $psql -U postgres -h localhost -p 5432 -d postgres -c "CREATE DATABASE urban_os OWNER urban_admin;"
& $psql -U postgres -h localhost -p 5432 -d postgres -c "CREATE DATABASE urban_os_test OWNER urban_admin;"
```

Then enable PostGIS in both databases (as `urban_admin`):

```powershell
$env:PGPASSWORD = 'YOUR_PASSWORD'
& $psql -U urban_admin -h localhost -p 5432 -d urban_os -c "CREATE EXTENSION IF NOT EXISTS postgis;"
& $psql -U urban_admin -h localhost -p 5432 -d urban_os_test -c "CREATE EXTENSION IF NOT EXISTS postgis;"
& $psql -U urban_admin -h localhost -p 5432 -d urban_os -c "SELECT postgis_version();"
```

If PostgreSQL is installed elsewhere, adjust `$psql`.

> In this development machine PostgreSQL runs manually. Start it with
> `pg_ctl start -D 'C:\Program Files\PostgreSQL\19\data'` (do not rely on the Windows
> service, whose service name may differ).

---

## 6. Run Alembic migrations

The schema is created in two revisions: `0001_foundation` (identity/RBAC) and
`600b9e4ebd57_phase2_complaint_workflow_and_urban_` (the full complaint, asset, safety,
optimization, and audit schema, including 10 PostGIS spatial indexes).

```powershell
cd C:\Projects\FYP\backend
.\.venv\Scripts\Activate.ps1
alembic upgrade head
alembic current          # should print 600b9e4ebd57 (head)
```

To roll everything back:

```powershell
alembic downgrade base
```

---

## 7. Seed demo data

```powershell
cd C:\Projects\FYP\backend
.\.venv\Scripts\Activate.ps1
python -m app.core.seed
```

Or from the repository root:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\seed_demo.ps1
```

The seed is idempotent and creates clearly labelled `DEMO DATA`:

- 5 departments (`DEMO-SL`, `DEMO-GD`, `DEMO-PK`, `DEMO-WS` Women Safety Cell, `DEMO-GN`).
- 5 demo wards.
- Gardens, parking zones, civic assets, street lights.
- 7 demo complaints (including two intentionally unassigned complaints,
  `CMP-DEMO-0006` / `CMP-DEMO-0007`, so the optimizer has work to do).
- Demo AI predictions.

### Demo accounts

All seeded accounts have `must_change_password = true`. Change them before any real use.

| Role | Email | Password |
|---|---|---|
| Admin | `admin@urbanos.dev` | `Admin@12345` |
| Citizen | `citizen@urbanos.dev` | `Citizen@12345` |
| Officer — Street Lights | `officer.lights@urbanos.dev` | `Officer@12345` |
| Officer — Gardens | `officer.gardens@urbanos.dev` | `Officer@12345` |
| Officer — Parking | `officer.parking@urbanos.dev` | `Officer@12345` |
| Officer — Women Safety Cell | `officer.safety@urbanos.dev` | `Officer@12345` |
| Officer — General Services | `officer.general@urbanos.dev` | `Officer@12345` |

> These passwords exist **only** for the demo seed and must never be used in production.

---

## 8. Run the app

### Terminal 1 — backend

```powershell
cd C:\Projects\FYP\backend
.\.venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Or:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\run_backend.ps1
```

- Health: `http://127.0.0.1:8000/health`
- Swagger UI: `http://127.0.0.1:8000/docs`
- OpenAPI JSON: `http://127.0.0.1:8000/openapi.json`

### Terminal 2 — frontend

```powershell
cd C:\Projects\FYP\frontend
npm run dev
```

Open `http://127.0.0.1:5173`. Or use `.\scripts\run_frontend.ps1`.

> Always restart the backend after editing Python files (the default run script does not
> enable `--reload`). The frontend dev server hot-reloads automatically.

---

## 9. Tests and build

Backend full suite (requires the `urban_os_test` database + PostGIS):

```powershell
cd C:\Projects\FYP\backend
.\.venv\Scripts\Activate.ps1
python -m pytest -q
```

The suite recreates the test schema per session and isolates data per test. Current
result: **41 passing** (auth, complaints, assets, parking, safety, AI/vision, GIS,
optimization, analytics/audit, and department/officer management).

Frontend:

```powershell
cd C:\Projects\FYP\frontend
npm run lint
npm test           # Vitest
npm run build       # Vite production build
```

Run everything from the root:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\test_all.ps1
```

> The Vite build emits a chunk-size warning (single >500 kB bundle). It is a warning, not
> an error; the build succeeds. Code-splitting can be added later if desired.

---

## 10. Roles and permissions

| Capability | Citizen | Officer | Admin |
|---|---|---|---|
| Register / login / change own password | ✅ | ✅ | ✅ |
| Submit civic complaints + images | ✅ | — | ✅ |
| Submit safety reports / trigger SOS | ✅ | — | ✅ |
| View only own complaints | ✅ | — | — |
| View only assigned complaints | — | ✅ | ✅ |
| Accept / reject / progress / resolve assigned tasks | — | ✅ | ✅ |
| Assign complaints to officers | — | — | ✅ |
| Verify / close complaints | — | — | ✅ |
| Manage users, officers, departments | — | — | ✅ |
| Analytics, audit log, AI prediction history | — | — | ✅ |
| Run assignment optimization | — | — | ✅ |
| Safety console (reports/SOS) | — | Safety Cell only | ✅ |

The backend enforces all of this server-side (`require_admin`, `require_officer`,
`require_citizen`, scoped complaint queries, and per-request ownership checks). The
frontend additionally hides routes with role guards.

---

## 11. Shared complaint workflow

One workflow is reused across all four civic modules via a single service and a
status-transition map:

```
submitted → ai_processing → pending_assignment → assigned → accepted
         → in_progress → resolved → verification_pending → closed
```

Side states:

- `rejected` — the officer declines an assignment (with a reason).
- `escalated` — an admin escalates from any active state.
- `verification_pending` → `closed` requires admin verification.

Forward-only transitions are validated server-side; citizens can never change status.
Officers act only on their own assigned complaints. Admins can assign, reassign, verify,
close, and escalate.

---

## 12. Women Safety privacy and emergency workflow

Women Safety is deliberately **separate** from the civic complaint pipeline:

- Safety reports and SOS events are their own models (`safety_reports`, `sos_events`).
- They are **never** included in officer assignment optimization.
- Exact SOS coordinates, addresses, and reporter identity are **never** exposed in public
  or aggregate responses. Analytic responses include aggregate counts only.
- Exact safety-report coordinates and private details are visible only to authorized
  Women Safety Cell members (officers in department `DEMO-WS`) or admins.
- The safety console is one shared page gated by `GET /api/safety/permissions`.

SOS is a dedicated emergency lifecycle (`active → acknowledged → resolved`, or `cancelled`)
managed through `/api/safety/sos/*`, not through the complaint workflow.

---

## 13. AI-assisted triage

The complaint classifier is **hybrid and explainable**:

1. A deterministic rule/keyword classifier (`provider = rule_based`,
   `model = urbanos-keyword-v1`) always runs and is the default.
2. OpenCV image-quality statistics can nudge confidence and are recorded as evidence.
3. An **optional** LLM fallback is consulted only when local rule confidence is below
   `LLM_MIN_RULE_CONFIDENCE` and a provider/key is configured. It never silently overrides
   the rule result and is always recorded with its explanation.
4. An **optional** local YOLO model (`.pt`) is used only when `YOLO_MODEL_PATH` points to an
   existing file. No model is downloaded at request time.

Every prediction is stored in `ai_predictions` with provider, model, confidence, and an
explanation. The priority engine is a transparent weighted score (priority, severity,
distance, department match, workload, skills), not a black box. `GET /api/ai/status`
reports which optional services are available, without exposing secrets.

---

## 14. GIS

`GET /api/gis/overview` powers the Leaflet map for admins and officers:

- Street lights, gardens, parking zones, and civic assets as map layers.
- Admin map: all civic complaints; officer map: only their assigned task locations.
- **Excludes** Women Safety reports and SOS events entirely, to protect privacy.
- Uses OpenStreetMap tiles; no paid map provider.

---

## 15. Quantum vs classical optimization (honest framing)

`POST /api/optimization/runs` (admin only) assigns pending civic complaints to available
officers:

- **Classical baseline:** SciPy Hungarian algorithm solves the full assignment.
- **Quantum:** a Qiskit QAOA subproblem is bounded by `QAOA_MAX_QUBITS` (default 6). QAOA
  runs on a local statevector simulator with COBYLA. Infeasible QAOA bitstrings are
  greedily repaired and explicitly marked as repaired.
- The response reports objective values, assignment, solver wall time, and a winner of
  `classical`, `qaoa`, or `tie`.

The project does **not** claim QAOA always wins. On the demo data it currently ties the
classical objective for the small subproblem while taking much longer (~14 s vs
milliseconds). This is an honest academic comparison, not a production quantum claim.
SOS and safety incidents are excluded from optimization by design.

---

## 16. Demo-data labelling

All seed rows are marked `is_demo = true` and/or carry `DEMO DATA` in their names,
descriptions, and explanations. Demo data exists only to make the dashboards and the
optimizer demonstrable. Nothing on the dashboards is fabricated at request time — every
number is computed from the database.

See [`docs/demo-data.md`](docs/demo-data.md).

---

## 17. API reference (selected)

Base prefix: `/api`.

**Auth:** `POST /auth/register`, `POST /auth/login`, `GET /auth/me`,
`POST /auth/change-password`

**Users (admin):** `GET/POST /users`, `GET/PATCH/DELETE /users/{id}`

**Complaints:** `GET/POST /complaints`, `GET /complaints/my`, `GET /complaints/summary`,
`GET /complaints/categories`, `GET /complaints/{id}`,
`GET /complaints/{id}/images/{image_id}`,
`POST /complaints/{id}/images`, `POST /complaints/{id}/evidence`,
`PATCH /complaints/{id}/status`, `POST /complaints/{id}/assign`,
`POST /complaints/{id}/assignment-response`

**Officers:** `GET /officers`, `GET /officers/me`, `PATCH /officers/me/availability`,
`PATCH /officers/{id}` (admin)

**Departments:** `GET/POST /departments`, `GET /departments/all`,
`PATCH /departments/{id}`

**Assets:** `GET /assets`, `GET/PATCH /assets/{id}`, `GET /assets/street-lights`,
`GET/PATCH /assets/street-lights/{id}`, `GET /assets/gardens`,
`GET/PATCH /assets/gardens/{id}`

**Parking:** `GET/POST /parking/zones`, `GET/PATCH /parking/zones/{id}`,
`PATCH /parking/zones/{id}/occupancy`,
`POST /parking/zones/{id}/observations`,
`POST /parking/zones/{id}/analyze-image`

**Safety:** `GET /safety/permissions`, `GET /safety/categories`,
`GET/POST /safety/reports`, `GET /safety/reports/{id}`,
`PATCH /safety/reports/{id}/status`,
`GET /safety/reports/{id}/images/{image_id}`,
`GET/POST /safety/sos`, `GET /safety/sos/mine`, `GET /safety/sos/{id}`,
`POST /safety/sos/{id}/acknowledge`, `POST /safety/sos/{id}/cancel`,
`POST /safety/sos/{id}/resolve`

**GIS:** `GET /gis/overview`

**Optimization (admin):** `POST /optimization/runs`, `GET /optimization/runs`,
`GET /optimization/runs/{id}`

**AI:** `GET /ai/status`, `GET /ai/predictions` (admin)

**Analytics / audit (admin):** `GET /analytics/overview`, `GET /audit-logs`

**Notifications:** `GET /notifications`, `POST /notifications/{id}/read`,
`POST /notifications/read-all`

**System:** `GET /health`

---

## 18. Project structure

```
backend/
  app/
    ai/            # rule classifier, priority engine, optional vision + LLM
    api/routes/    # FastAPI routers (auth, complaints, assets, safety, ...)
    core/          # config, security, enums, RBAC, seed
    db/            # engine/session base
    models/        # SQLAlchemy models (incl. safety, optimization, audit)
    schemas/       # Pydantic request/response models
    services/      # business logic (complaints, safety, GIS, optimization, analytics)
  alembic/         # migration environment + two revisions
  tests/           # Pytest suite
frontend/
  src/
    components/    # UI kit, maps, complaint widgets, auth image
    layouts/       # public, citizen, officer, admin shells
    pages/         # public, auth, citizen, officer, admin, safety, gis
    routes/        # route table + role guards
    services/      # Axios API clients
    hooks/         # auth, toast
docs/              # architecture, demo data
scripts/           # run_backend, run_frontend, seed_demo, test_all
storage/           # local uploads/evidence/demos (gitignored content)
```

---

## 19. Known limitations / notes

- LLM fallback and YOLO object detection are **optional** and disabled by default (no API
  key, no `.pt` model shipped). OpenCV quality analysis and the rule classifier always work.
- QAOA runs on a simulator with a small bounded subproblem; it is a research comparison,
  not a claim of quantum advantage.
- Automated password-reset **email delivery** is not implemented; the forgot-password page
  is an interface only. Admins can create accounts and set temporary passwords.
- Uploaded files are stored on the local filesystem behind an abstraction; swap in
  S3/MinIO for multi-node deployments.
- The Vite build is a single bundle (chunk-size warning). Fine for local FYP use.

---

## 20. Troubleshooting

**`psql` not recognized:** use the full path `C:\Program Files\PostgreSQL\19\bin\psql.exe`.

**PostgreSQL stopped:** start it manually with
`pg_ctl start -D 'C:\Program Files\PostgreSQL\19\data'` using the PostgreSQL `bin` path.

**Password authentication failed:** update `DATABASE_URL` / `TEST_DATABASE_URL` in
`backend\.env`.

**PowerShell blocks venv activation:**
```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
```

**Frontend cannot reach backend:** confirm FastAPI is on port 8000 and
`frontend\.env` has `VITE_API_BASE_URL=http://localhost:8000`.

**`CREATE EXTENSION postgis` fails:** install PostGIS via Stack Builder for your
PostgreSQL version.

**New backend routes return 404:** restart uvicorn — the default run script does not use
`--reload`.

---

## 21. Git

The repository is on branch `main`. Phase 1 fixes and all later-phase work are currently
uncommitted pending final review. To snapshot the complete system:

```powershell
cd C:\Projects\FYP
git status --short
git add .
git commit -m "Complete Smart City UrbanOS: modules, AI, GIS, QAOA, analytics"
```


## Women Safety SOS SMS demonstration

The SMS integration defaults to `SMS_MODE=demo` and does not send real SMS. Follow `docs/SOS_SMS_AND_ACKNOWLEDGEMENT.md` to run the worker and demonstrate contact acknowledgements. Use `SMS_MODE=live` only after configuring an authorised SMS provider and the required sender/template registration.
