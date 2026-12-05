"""Signal safeguards: 3-sample rolling median filter."""
from __future__ import annotations

from collections import deque
from statistics import median
from typing import Iterable


class RollingMedian:
    """Causal rolling median. Until the window fills, the median of what is available is returned."""

    def __init__(self, size: int = 3) -> None:
        if size < 1:
            raise ValueError("size must be >= 1")
        self._buf: deque[float] = deque(maxlen=size)

    def update(self, value: float) -> float:
        self._buf.append(float(value))
        return float(median(self._buf))


def median_filter(values: Iterable[float], size: int = 3) -> list[float]:
    f = RollingMedian(size)
    return [f.update(v) for v in values]
