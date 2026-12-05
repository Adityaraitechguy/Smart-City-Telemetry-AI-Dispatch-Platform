"""Silent hypoxia rule.

Flag when SpO2 falls by >= 3 percentage points within the last 60 s while the
heart-rate range over the same window stays under 10 bpm (no compensatory response).
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Sequence

WINDOW_S = 60.0
SPO2_DROP_PCT = 3.0
HR_VARIATION_BPM = 10.0
MIN_SPAN_S = 30.0  # need at least this much history before the rule can fire


@dataclass(frozen=True)
class HypoxiaResult:
    flag: bool
    spo2_drop: float
    hr_variation: float
    span_s: float


def check_silent_hypoxia(
    samples: Sequence[tuple[float, float, float]],
) -> HypoxiaResult:
    """samples: (timestamp_s, heart_rate, spo2), filtered, oldest first."""
    if not samples:
        return HypoxiaResult(False, 0.0, 0.0, 0.0)
    t_end = samples[-1][0]
    window = [s for s in samples if s[0] >= t_end - WINDOW_S]
    span = window[-1][0] - window[0][0]
    hrs = [s[1] for s in window]
    spo2s = [s[2] for s in window]
    # Baseline = highest SpO2 seen in the window, so a decline that started mid-window counts.
    drop = max(spo2s) - spo2s[-1]
    hr_var = max(hrs) - min(hrs)
    flag = span >= MIN_SPAN_S and drop >= SPO2_DROP_PCT and hr_var < HR_VARIATION_BPM
    return HypoxiaResult(flag, round(drop, 2), round(hr_var, 2), round(span, 1))
