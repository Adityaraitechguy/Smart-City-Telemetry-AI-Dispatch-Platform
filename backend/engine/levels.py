"""Risk levels shared by every layer. Ordering matters: higher value = more severe."""
from __future__ import annotations

from enum import IntEnum


class Level(IntEnum):
    NORMAL = 0
    WARNING = 1
    CRITICAL = 2

    @property
    def label(self) -> str:
        return self.name.capitalize()

    @classmethod
    def from_label(cls, label: str) -> "Level":
        return cls[label.strip().upper()]
