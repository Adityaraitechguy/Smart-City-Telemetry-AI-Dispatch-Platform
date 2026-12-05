"""Arbitration: the most severe verdict wins (Normal < Warning < Critical)."""
from __future__ import annotations

from engine.levels import Level


def arbitrate(*verdicts: Level) -> Level:
    if not verdicts:
        return Level.NORMAL
    return max(verdicts)
