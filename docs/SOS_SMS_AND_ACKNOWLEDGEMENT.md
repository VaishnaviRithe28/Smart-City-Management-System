# UrbanOS SOS SMS and Contact Acknowledgement

## SMS modes

UrbanOS supports two explicit modes controlled by `SMS_MODE` in `backend/.env`:

- `SMS_MODE=demo` (default): no external SMS request is made. The worker records each opted-in contact alert as `simulated`, logs a masked phone number and the acknowledgement URL, and the citizen SOS history shows an **Open demo acknowledgement** link. Open that link in another browser/private window to demonstrate **I can help** / **I cannot help**. The UI and database status say `simulated`; a clearly labelled message preview and demo acknowledgement link are shown in SOS history. They must never be described as an SMS delivered to a phone.
- `SMS_MODE=live`: uses MSG91 only when the API key, approved template and public HTTPS API URL are configured. Real delivery requires the provider and applicable Indian DLT setup described below.

For a local demo, start the API at `http://127.0.0.1:8000`, run the worker, sign in as a citizen with opted-in contacts, raise SOS, then refresh SOS history. Use the **Open demo acknowledgement** link for a contact response. If testing from another device, set `PUBLIC_API_BASE_URL` to a reachable development HTTPS/tunnel URL.

## Behaviour

1. A citizen presses the existing one-tap SOS button.
2. UrbanOS creates the SOS and snapshots the citizen's emergency contacts who have explicit SMS consent.
3. The API returns immediately. SMS submissions are handled by the separate SOS worker so a slow SMS provider does not delay the SOS request.
4. The worker submits an SMS through MSG91 using the approved template.
5. The SMS contains a unique acknowledgement URL. The contact opens it and chooses **I can help** or **I cannot help**. The backend stores the response and timestamp against that contact and SOS. Only an explicit **I can help** response stops the no-contact-response escalation. This is a web-link acknowledgement, not an SMS reply.
6. If no contact acknowledges before `SOS_CONTACT_ACK_TIMEOUT_SECONDS`, the worker sends a second urgent in-app notification to active administrators and Women Safety Cell officers assigned to the citizen's ward. The staff dashboard is still notified immediately when the SOS is created.
7. Ward routing has a safety fallback: if the citizen has no ward, or no active Women Safety Cell officer is assigned to that ward, the SOS is routed to all active Women Safety Cell officers. Active administrators are notified in every case.
7. A contact acknowledgement means the contact has seen the alert; it does not mean that help has arrived or that emergency services have been dispatched.

## Configure real SMS delivery

Real SMS delivery is not possible until the operator/provider account is configured. For India, MSG91 requires its SMS channel setup, a registered sender/header and an approved DLT content template. See MSG91's official setup guide: https://msg91.com/en/help/dlt-registration-in-india/step-by-step-guide-to-implement-dlt-in-sms and send API: https://docs.msg91.com/sms/send-sms.

1. Create and verify an MSG91 account.
2. Complete the required Indian DLT entity/header/template registration for the organisation and use case.
3. Create an approved SOS SMS template with two variables: SOS public ID (`VAR1`) and acknowledgement URL (`VAR2`). Example template text (submit the final wording for DLT approval):

   `UrbanOS emergency alert: SOS ID {#var#}. A person needs urgent assistance. If you can respond, open this link: {#var#}. Acknowledging confirms receipt only.`

4. Copy `backend/.env.sms.example` values into `backend/.env` and set:
   - `MSG91_AUTH_KEY`
   - `MSG91_SOS_TEMPLATE_ID`
   - `MSG91_WEBHOOK_SECRET`
   - `PUBLIC_API_BASE_URL` to the public HTTPS backend origin (for example `https://api.example.in`, without `/api`).
5. Configure the MSG91 delivery-report webhook to call:
   `https://YOUR_PUBLIC_API/api/safety/sos/sms-delivery-webhook`
   Add the custom header `X-MSG91-Webhook-Secret` with the same value as `MSG91_WEBHOOK_SECRET`. The webhook updates `accepted` SMS records to `delivered` or `failed` where a provider request ID is supplied.
6. Ask contacts for permission before enabling SMS notifications. The contact form records this opt-in; only opted-in contacts are messaged.

## Run the worker

From the `backend` directory, in a separate terminal:

```powershell
.\.venv\Scripts\Activate.ps1
python -m app.workers.sos_escalation_worker
```

Keep this process running alongside FastAPI. It submits queued SMS messages and checks the acknowledgement deadline every `SOS_ESCALATION_POLL_SECONDS` seconds. For production, run it as a supervised background service rather than an interactive terminal.

## Database migration

From the `backend` directory:

```powershell
.\.venv\Scripts\Activate.ps1
alembic upgrade head
```

## Important limitations

- In demo mode, the application does not send real SMS and records alerts as `simulated`. In live mode, without valid MSG91 credentials, approved DLT setup, a public HTTPS API URL and a running worker, the application will not send real SMS. It records the alert as not configured/queued rather than claiming delivery.
- `accepted` means MSG91 accepted the request, not that the handset received it. Delivery status requires the delivery webhook.
- The acknowledgement link is a bearer link. Anyone who receives or is forwarded the SMS link can acknowledge it. Keep the public API HTTPS-only and protect the production `SECRET_KEY`.
- The worker escalates to the existing UrbanOS admin/Women Safety Cell in-app notification system. It prefers Women Safety Cell officers assigned to the citizen's ward and falls back to all active Women Safety Cell officers if ward routing is unavailable. It does not automatically dispatch police or emergency services. The user can call India's 112 emergency number directly from the app.
