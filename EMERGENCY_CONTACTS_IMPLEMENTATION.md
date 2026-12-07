# UrbanOS – Emergency Contacts (Implementation 1)

This working copy adds private emergency-contact management for citizen accounts.

## Included

- SQLAlchemy `EmergencyContact` model linked to the owning citizen account.
- Alembic migration `7c1a2b3d4e5f_emergency_contacts.py`.
- Authenticated citizen-only API to list, create, update, and delete contacts.
- Maximum of five contacts per citizen.
- Optional relationship label and a primary-contact flag.
- Setting a contact as primary clears the primary flag from the user's other contacts.
- React UI on the Women Safety page to add, edit, list, and delete contacts.
- API responses are scoped to the signed-in citizen; a citizen cannot read or modify another user's contacts by changing an ID.

## Apply the database migration

From the `backend` directory, activate the project's Python environment and run:

```bash
alembic upgrade head
```

Then start the backend and frontend using the project's normal run instructions.

## API endpoints

- `GET /api/safety/emergency-contacts`
- `POST /api/safety/emergency-contacts`
- `PUT /api/safety/emergency-contacts/{contact_id}`
- `DELETE /api/safety/emergency-contacts/{contact_id}`

Example create payload:

```json
{
  "name": "Trusted Contact",
  "phone": "+919876543210",
  "relationship_label": "Family",
  "is_primary": true
}
```

## Important current limitation

This implementation only saves and manages contacts. It does **not yet send SMS, WhatsApp, push notifications, or phone calls to them**. It also does not yet change the existing SOS form or add escalation. Those are subsequent implementation steps and require a configured delivery provider / platform permissions. The current in-app Women Safety Cell/admin notification behavior remains unchanged.

## Validation status

- Python source compilation passed with `python -m compileall -q backend/app`.
- Full backend tests and frontend production build were not run in this environment: backend dependencies (including GeoAlchemy2) and frontend `node_modules` are not installed here.
