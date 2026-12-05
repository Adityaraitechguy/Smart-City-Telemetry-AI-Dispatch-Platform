"""Layer 2 feature extraction over a 60 s window."""
from __future__ import annotations

from typing import Sequence

import numpy as np

FEATURE_NAMES = (
    "hr_mean", "hr_std", "hr_slope",
    "spo2_mean", "spo2_std", "spo2_slope",
    "hr_spo2_ratio",
)
WINDOW_S = 60.0
MIN_SAMPLES = 45  # Layer 2 abstains until ~45 s of history exists


def _slope(t: np.ndarray, y: np.ndarray) -> float:
    if len(t) < 2 or np.ptp(t) == 0:
        return 0.0
    return float(np.polyfit(t - t[0], y, 1)[0])  # units per second


def extract_features(samples: Sequence[tuple[float, float, float]]) -> np.ndarray:
    """samples: (timestamp_s, hr, spo2) oldest first; uses the trailing 60 s."""
    if not samples:
        raise ValueError("empty window")
    arr = np.asarray(samples, dtype=float)
    arr = arr[arr[:, 0] >= arr[-1, 0] - WINDOW_S]
    t, hr, spo2 = arr[:, 0], arr[:, 1], arr[:, 2]
    hr_mean, spo2_mean = float(hr.mean()), float(spo2.mean())
    return np.array([
        hr_mean, float(hr.std()), _slope(t, hr),
        spo2_mean, float(spo2.std()), _slope(t, spo2),
        hr_mean / spo2_mean if spo2_mean else 0.0,
    ])
