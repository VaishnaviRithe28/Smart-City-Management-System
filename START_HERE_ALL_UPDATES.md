# UrbanOS — Combined Project Package (SOS + GIS/GPS)

This package combines the uploaded UrbanOS project with the Women Safety SOS updates and the map/GPS location updates in one folder.

## What's included

### Women Safety / SOS
- Emergency contact management (add, view, edit, delete; contact consent is stored).
- One-tap SOS flow; GPS capture is attempted but SOS creation should not depend on GPS being available.
- Demo SMS mode (`SMS_MODE=demo`) that does not send real SMS. It records simulated alerts and provides a demo acknowledgement link.
- Contact acknowledgement choices (`I can help` / `I cannot help`) and response timestamps.
- Background worker for queued demo/live SMS handling and no-response escalation.
- Existing Women Safety Cell/admin in-app notification and acknowledgement/resolution flow.
- Ward-aware Women Safety Cell routing with fallback when a ward/team match is unavailable.
- Direct 112 call option in the frontend; this opens the phone dialler and does not dispatch police automatically.

### Map / GIS / GPS
- Default demo map centre moved to Matunga, Mumbai.
- Development seed data for demo parking, gardens, streetlights and related demo geometry is moved to a synthetic Matunga-area cluster. These are illustrative coordinates, not verified municipal asset locations or official ward boundaries.
- Re-running the development seed refreshes only matching demo records (`is_demo=true` and/or the seed's fixed demo identifiers). Back up the database first and do not run the development seed against production data.
- Admin can capture and save current GPS coordinates for gardens, streetlights and parking zones.
- Citizen parking, gardens and streetlights pages can centre the map on the viewer's current device location.
- The purple map marker represents the viewer's current location. Infrastructure markers represent saved coordinates for each asset.
- GPS capture requires browser permission and `localhost` or HTTPS.

## Before you start

1. Keep a backup of your original project folder and database.
2. Extract this ZIP to a new folder.
3. Use the same PostgreSQL/PostGIS setup expected by the project README.
4. Do not copy any old `.venv` folder from another machine. Create a fresh virtual environment if needed.
5. Do not put real API keys/passwords in source files or share your `.env` file.

## Windows / VS Code setup

### 1. Configure backend environment

Open a PowerShell terminal at the extracted project root:

```powershell
cd backend
Copy-Item .env.example .env
```

Edit `backend/.env` and set at least:

- `DATABASE_URL` to your local PostgreSQL database URL.
- `TEST_DATABASE_URL` to a separate test database URL if you intend to run integration tests.
- `SECRET_KEY` to a long random development secret.
- Check `STORAGE_ROOT`, `UPLOAD_DIR`, `EVIDENCE_DIR`, and `DEMO_DIR`; change them to valid folders on your computer if needed.
- Keep `SMS_MODE=demo` for the academic demo. Leave MSG91 credentials blank. Demo mode does not send SMS to real phones.

### 2. Create the Python environment and install dependencies

From the `backend` folder:

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

If PowerShell blocks activation for this terminal, run:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
```

### 3. Start PostgreSQL/PostGIS

Make sure PostgreSQL is running and that the database named in `DATABASE_URL` exists. The project requires PostGIS to be installed/enabled as described in the main `README.md`.

### 4. Apply database migrations

Still in `backend` with `.venv` active:

```powershell
alembic upgrade head
alembic current
```

Do not run `alembic downgrade base` on a database containing data you want to keep.

### 5. Refresh development demo data

Only do this on your development/demo database, after backing it up:

```powershell
python -m app.core.seed
```

This refreshes the seed-defined demo coordinates around Matunga. These are synthetic demo points, not live municipal data. Existing non-demo records are not intended to be changed by the seed update.

### 6. Start the backend API

Keep this terminal open:

```powershell
uvicorn app.main:app --reload
```

API base URL: `http://127.0.0.1:8000`

### 7. Start the SOS background worker

Open a second PowerShell terminal:

```powershell
cd path\to\extracted\FYP-main\backend
.\.venv\Scripts\Activate.ps1
python -m app.workers.sos_escalation_worker
```

Keep this terminal open while testing SOS. In demo mode, the worker records simulated SMS events and checks acknowledgement deadlines. It does not send real SMS.

### 8. Configure and start the frontend

Open a third PowerShell terminal:

```powershell
cd path\to\extracted\FYP-main\frontend
Copy-Item .env.example .env
npm install
npm run dev
```

If `frontend/.env` needs adjustment, set `VITE_API_BASE_URL=http://localhost:8000`.

Open the local URL printed by Vite, usually `http://localhost:5173`.

## Suggested demo accounts

The seed creates demo accounts documented in the main `README.md`. Use the seeded citizen account to test emergency contacts and SOS; use the admin and Women Safety Cell officer accounts to view the staff side. Change the demo passwords when prompted. These credentials are for local demonstration only.

## End-to-end SOS demo checklist

1. Sign in as the demo citizen.
2. Open Women Safety and add two emergency contacts with valid-format phone numbers; enable consent for notifications.
3. Trigger one-tap SOS.
4. Confirm the SOS appears in history and the worker records simulated SMS alerts.
5. Open the **Open demo acknowledgement** link for one contact in a browser tab and choose **I can help**.
6. Refresh SOS history and confirm the contact response and timestamp appear.
7. Trigger a second SOS and do not acknowledge either contact. Keep the worker running and wait for the configured timeout (`SOS_CONTACT_ACK_TIMEOUT_SECONDS`, default 90 seconds). Confirm escalation appears in the staff/admin in-app notifications.
8. Test `I cannot help` separately. This is a response, but it is not a confirmation that someone can assist.
9. Sign in as an authorised Women Safety Cell officer/admin and acknowledge/resolve the SOS using the existing staff workflow.
10. Test cancellation and confirm cancelled SOS events are not treated as active emergencies.

For ward-routing tests, assign the citizen and Women Safety Cell officer to the intended ward in the database/admin UI. Confirm the assigned ward receives the notification. If no suitable officer is assigned, the documented fallback notifies active Women Safety Cell officers.

## End-to-end map/GPS demo checklist

1. Sign in as admin and open Civic Assets.
2. Edit a demo garden and capture current GPS only while physically at the real garden; save it.
3. Repeat for a streetlight.
4. Open Admin Parking Zones and capture GPS for a parking zone while physically at that facility.
5. Sign in as citizen and open Parking, Gardens and Street Lights.
6. Allow browser location permission and use **Find nearest** (Parking) or **Locate me** (Gardens/Street Lights).
7. Confirm the purple marker is your device location and the asset markers show the saved coordinates.

Important: The seeded Matunga asset markers are synthetic. They are not the actual locations of nearby parking, gardens or streetlights. To show real locations, capture GPS at each facility or import verified municipal coordinates. GPS does not automatically discover city infrastructure.

## SMS and emergency-service limitations

- `SMS_MODE=demo` is the safe default. A simulated alert is not an SMS delivered to a handset.
- Real SMS requires a configured provider (the code includes MSG91 integration), approved templates/sender details and applicable Indian DLT/provider requirements, plus a public HTTPS backend URL for acknowledgement links.
- A contact acknowledgement is a response to the link, not proof that help arrived.
- The app's 112 option opens the device dialler. UrbanOS does not automatically dispatch police or emergency services.
- Browser GPS and demo acknowledgement links should be tested on `localhost` or a reachable HTTPS origin. A link using `127.0.0.1` only works on the same computer.

## Verification status / known limitations

- Backend Python syntax and selected service smoke checks were performed during preparation.
- Full PostgreSQL/PostGIS integration tests and the frontend production build have not been verified in this environment. Run the project's test instructions locally after installing dependencies.
- If a command fails, copy the complete terminal error (hide passwords/API keys) and share it so the issue can be diagnosed.

## Important

This is an academic prototype. Do not use it as a real emergency-response service until security review, privacy review, SMS provider setup, operational staffing, delivery monitoring, and authorised emergency-service integration are completed.
