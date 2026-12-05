"""Alert throttling: at most one alert per device per window (default 120 s).

Escalation (e.g. Warning -> Critical) inside the window is allowed through so a
worsening patient is never silenced by an earlier, milder alert.
"""
from __future__ import annotations

from dataclasses import dataclass

from engine.levels import Level

THROTTLED = "Throttled (Suppressed)"
RAISED = "Alert raised"
NO_ALERT = "No alert"


@dataclass
class _Last:
    ts: float
    level: Level


class AlertThrottle:
    def __init__(self, window_s: float = 120.0) -> None:
        self.window_s = window_s
        self.enabled = True
        self._last: dict[str, _Last] = {}

    def check(self, device_id: str, level: Level, now: float) -> str:
        """Return RAISED or THROTTLED for a non-normal verdict, NO_ALERT for normal."""
        if level == Level.NORMAL:
            return NO_ALERT
        last = self._last.get(device_id)
        if (
            self.enabled
            and last is not None
            and now - last.ts < self.window_s
            and level <= last.level
        ):
            return THROTTLED
        self._last[device_id] = _Last(now, level)
        return RAISED

    def reset(self) -> None:
        self._last.clear()
