# Demo data

The seed command (`python -m app.core.seed`) creates clearly labelled demo records so the
dashboards and optimizer can be demonstrated. All seed rows are marked `is_demo = true`
and/or carry `DEMO DATA` in their names and descriptions.

## What the seed creates

- 5 departments: `DEMO-SL` (Street Light Maintenance), `DEMO-GD` (Parks and Gardens),
  `DEMO-PK` (Parking Management), `DEMO-WS` (Women Safety Cell), `DEMO-GN` (General Civic
  Services).
- 5 demo wards (`DEMO-W01`–`DEMO-W05`).
- Gardens, parking zones, civic assets, and street lights.
- 7 demo complaints, including two intentionally unassigned complaints
  (`CMP-DEMO-0006`, `CMP-DEMO-0007`) so the assignment optimizer has work to do.
- Demo AI predictions.

The seed is idempotent: running it again updates missing links and does not duplicate rows.

## Seed accounts

All seeded accounts have `must_change_password = true`.

| Role | Email | Password |
|---|---|---|
| Admin | `admin@urbanos.dev` | `Admin@12345` |
| Citizen | `citizen@urbanos.dev` | `Citizen@12345` |
| Officer — Street Lights | `officer.lights@urbanos.dev` | `Officer@12345` |
| Officer — Gardens | `officer.gardens@urbanos.dev` | `Officer@12345` |
| Officer — Parking | `officer.parking@urbanos.dev` | `Officer@12345` |
| Officer — Women Safety Cell | `officer.safety@urbanos.dev` | `Officer@12345` |
| Officer — General Services | `officer.general@urbanos.dev` | `Officer@12345` |

## Rules

- Do **not** use these credentials in a production deployment.
- Change every password before any real use.
- Demo data is never generated at request time; dashboards compute from the database.
- Only the seed data is fabricated. The application itself does not invent values.
