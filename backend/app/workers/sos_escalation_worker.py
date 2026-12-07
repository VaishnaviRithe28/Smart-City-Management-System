"""Poll for SOS events with no emergency-contact acknowledgement.

Run from the backend directory:
    python -m app.workers.sos_escalation_worker
"""
from __future__ import annotations

import logging
import time

from app.core.config import settings
from app.db.session import SessionLocal
from app.services.safety_service import process_due_sos_escalations, process_pending_sos_contact_sms

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("sos-escalation-worker")


def main() -> None:
    interval = max(5, settings.sos_escalation_poll_seconds)
    logger.info("SOS escalation worker started; polling every %s seconds", interval)
    while True:
        db = SessionLocal()
        try:
            submitted = process_pending_sos_contact_sms(db)
            if submitted:
                logger.info("Processed %s queued SOS contact SMS alert(s)", submitted)
            count = process_due_sos_escalations(db)
            if count:
                logger.warning("Escalated %s SOS event(s) with no contact acknowledgement", count)
        except Exception:
            logger.exception("SOS escalation polling failed")
        finally:
            db.close()
        time.sleep(interval)


if __name__ == "__main__":
    main()
