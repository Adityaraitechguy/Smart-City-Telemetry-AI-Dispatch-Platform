"""Optional SMTP email alerts. Disabled unless EMAIL_ENABLED=true and SMTP_* are set."""
from __future__ import annotations

import logging
import smtplib
import threading
from email.message import EmailMessage

from core.config import Settings

log = logging.getLogger(__name__)


class EmailNotifier:
    def __init__(self, cfg: Settings) -> None:
        self.cfg = cfg
        self.enabled = cfg.email_enabled and cfg.smtp_configured

    @property
    def available(self) -> bool:
        return self.cfg.smtp_configured

    def send_async(self, subject: str, body: str) -> bool:
        if not (self.enabled and self.available):
            return False
        threading.Thread(target=self._send, args=(subject, body), daemon=True).start()
        return True

    def _send(self, subject: str, body: str) -> None:
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = self.cfg.smtp_from
        msg["To"] = self.cfg.smtp_to
        msg.set_content(body + "\n\n-- Research prototype, simulated data. Not a medical device.")
        try:
            with smtplib.SMTP(self.cfg.smtp_host, self.cfg.smtp_port, timeout=10) as s:
                s.starttls()
                if self.cfg.smtp_user:
                    s.login(self.cfg.smtp_user, self.cfg.smtp_password)
                s.send_message(msg)
        except Exception as exc:  # never let email failures break the pipeline
            log.warning("Email alert failed: %s", exc)
