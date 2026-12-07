# Ward-Based Women Safety SOS Routing

## What changed

SOS notifications now use the citizen's existing ward assignment to target the Women Safety Cell:

- Active administrators are notified for every SOS.
- If the citizen has a ward and active Women Safety Cell officers are assigned to that same ward, only those ward officers receive the officer notification.
- If the citizen has no ward, or no active Women Safety Cell officer is assigned to that ward, all active Women Safety Cell officers are notified as a fallback.
- The same routing rule is used for the initial SOS alert and the later no-contact-acknowledgement escalation.
- The routing mode and citizen ward ID are recorded in the audit event for troubleshooting.

## Existing data used

No new database table or migration is required. The project already has:

- `citizens.ward_id`
- `officers.ward_id`
- `officers.department_id`

For ward routing to be specific, an administrator must assign the citizen to a ward and assign Women Safety Cell officers to the corresponding ward. If those assignments are missing, the fallback ensures the SOS still reaches the wider Women Safety Cell.

## Demonstration checklist

1. Create at least two wards.
2. Assign the demo citizen to Ward A.
3. Assign one Women Safety Cell officer to Ward A and another to Ward B.
4. Trigger an SOS as the citizen.
5. Verify that the admin and Ward A safety officer receive the notification, while the Ward B officer does not.
6. Configure a test citizen with no ward officer and verify the fallback sends notifications to all active Women Safety Cell officers.
7. Let the contact acknowledgement deadline expire in demo mode and verify the escalation uses the same ward routing.

## Privacy and safety

This routing selects staff recipients only. It does not expose exact SOS coordinates on public maps, does not assign SOS incidents through the ordinary civic complaint optimisation service, and does not automatically dispatch police or emergency services.
