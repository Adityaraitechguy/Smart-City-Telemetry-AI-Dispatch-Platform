"""Synthetic vital-sign generator (simulated ESP32 + MAX30102).

Used both by the live IoT simulator and to build the Random Forest training set,
so the model and the stream see the same signal physics.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np

SCENARIOS = ("normal", "tachycardia", "silent_hypoxia", "motion_artifact")


@dataclass
class Patient:
    base_hr: float
    base_spo2: float
    phase: float
    # Individual heart-rate variability, so "flat HR" alone never identifies a scenario.
    hr_breath_amp: float = 2.0
    hr_noise: float = 1.5
    # Per-episode parameters, re-drawn when the scenario changes.
    tachy_peak: float = 135.0
    hypoxia_rate: float = 0.12   # SpO2 points per second
    hypoxia_floor: float = 85.0
    scenario: str = "normal"
    t_onset: float = 0.0
    spo2_now: float = field(default=0.0)

    @classmethod
    def random(cls, rng: np.random.Generator) -> "Patient":
        p = cls(
            base_hr=float(rng.uniform(64, 84)),
            base_spo2=float(rng.uniform(96.5, 98.8)),
            phase=float(rng.uniform(0, 2 * math.pi)),
            hr_breath_amp=float(rng.uniform(0.4, 3.0)),
            hr_noise=float(rng.uniform(0.6, 1.8)),
        )
        p.spo2_now = p.base_spo2
        return p

    def set_scenario(self, scenario: str, t: float, rng: np.random.Generator, severe: bool = False) -> None:
        if scenario not in SCENARIOS:
            raise ValueError(f"unknown scenario {scenario}")
        self.scenario = scenario
        self.t_onset = t
        self.tachy_peak = float(rng.uniform(118, 150))
        self.hypoxia_rate = float(rng.uniform(0.17, 0.25) if severe else rng.uniform(0.08, 0.16))
        self.hypoxia_floor = float(rng.uniform(83, 89))


def sample(p: Patient, t: float, rng: np.random.Generator) -> tuple[float, float]:
    """Return one (heart_rate, spo2) reading at time t seconds."""
    dt = max(0.0, t - p.t_onset)
    breath = p.hr_breath_amp * math.sin(2 * math.pi * t / 18.0 + p.phase)
    hr = p.base_hr + breath + rng.normal(0, p.hr_noise)
    # Slow physiological drift (about +/-0.6 points over 4 min) so tiny declines are not alarming.
    target_spo2 = p.base_spo2 + 0.6 * math.sin(2 * math.pi * t / 240.0 + p.phase)

    if p.scenario == "tachycardia":
        ramp = min(1.0, dt / 30.0)
        hr = p.base_hr + (p.tachy_peak - p.base_hr) * ramp + rng.normal(0, 3.0)
        target_spo2 = p.base_spo2 - 0.8 * ramp
    elif p.scenario == "silent_hypoxia":
        # Flat heart rate, steady desaturation: the "happy hypoxic" pattern.
        hr = p.base_hr + breath + rng.normal(0, p.hr_noise)
        target_spo2 = max(p.hypoxia_floor, p.base_spo2 - p.hypoxia_rate * dt)

    # SpO2 relaxes toward its target (gives smooth recovery after an episode ends).
    p.spo2_now += (target_spo2 - p.spo2_now) * (1.0 if p.scenario == "silent_hypoxia" else 0.15)
    spo2 = p.spo2_now + rng.normal(0, 0.35)

    if p.scenario == "motion_artifact" and rng.random() < 0.10:
        # Isolated spikes from wrist movement; the median filter should reject them.
        hr += float(rng.choice([-1, 1]) * rng.uniform(30, 55))
        spo2 -= float(rng.uniform(5, 12))

    return round(float(np.clip(hr, 30, 220)), 1), round(float(np.clip(spo2, 70, 100)), 1)
