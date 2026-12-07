# One-tap SOS update

## What changed
- Removed the SOS confirmation form and optional message/address fields from the emergency trigger.
- A single tap now creates the SOS using the existing `POST /safety/sos` API.
- The browser attempts to obtain a recent location fix for up to 2.5 seconds. If location is unavailable or permission is denied, the SOS is still submitted without coordinates.
- Added a `tel:112` link so a user can open the device dialer for India's emergency helpline. The app does not automatically call 112.

## What remains to implement
- Saved emergency contacts are not yet notified by this change. The current backend creates in-app notifications for active administrators and Women Safety Cell officers.
- SMS/push delivery, delivery receipts, acknowledgement timeouts, automatic escalation and ward-based routing are not implemented by this change.

## Safety notes
- Do not describe an in-app notification as an SMS or guaranteed delivery.
- Location permission is optional; SOS creation must not depend on GPS being available.
- Test the `tel:112` link on a real mobile device. Browser desktop behavior may differ.
