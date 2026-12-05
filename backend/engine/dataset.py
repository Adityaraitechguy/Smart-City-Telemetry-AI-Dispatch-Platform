"""Synthetic training data for Layer 2, organised by session.

A session is one simulated patient recording under one scenario. Windows from the
same session are strongly correlated, so train/test splits are made by session.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from engine.features import extract_features
from engine.filters import RollingMedian
from engine.levels import Level
from simulator.signals import Patient, sample

SCENARIO_LABEL = {
    "normal": Level.NORMAL,
    "motion_artifact": Level.NORMAL,   # healthy patient, noisy sensor
    "tachycardia": Level.WARNING,
    "silent_hypoxia": Level.CRITICAL,
}


@dataclass(frozen=True)
class Window:
    session_id: str
    scenario: str
    features: np.ndarray
    label: int


def simulate_session(scenario: str, seconds: int, rng: np.random.Generator) -> list[tuple[float, float, float]]:
    p = Patient.random(rng)
    p.set_scenario(scenario, 0.0, rng, severe=bool(rng.random() < 0.3))
    f_hr, f_spo2 = RollingMedian(3), RollingMedian(3)
    out = []
    for t in range(seconds):
        hr, spo2 = sample(p, float(t), rng)
        out.append((float(t), f_hr.update(hr), f_spo2.update(spo2)))
    return out


def build_dataset(
    sessions_per_scenario: int = 40,
    seconds: int = 150,
    window_s: int = 60,
    stride_s: int = 10,
    seed: int = 7,
) -> list[Window]:
    rng = np.random.default_rng(seed)
    windows: list[Window] = []
    for scenario, label in SCENARIO_LABEL.items():
        for i in range(sessions_per_scenario):
            sid = f"{scenario}-{i:03d}"
            series = simulate_session(scenario, seconds, rng)
            for start in range(0, seconds - window_s + 1, stride_s):
                # Variable lengths (45-60 s) match what the live engine sees after warm-up.
                length = int(rng.integers(45, window_s + 1))
                chunk = series[start:start + length]
                windows.append(Window(sid, scenario, extract_features(chunk), int(label)))
    return windows
