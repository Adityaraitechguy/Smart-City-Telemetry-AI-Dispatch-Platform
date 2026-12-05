"""Layer 1: transparent clinical threshold rules.

Thresholds are prototype settings chosen for the simulation, not validated clinical
cut-offs. Each fired rule is returned as a human-readable reason.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from engine.levels import Level

SPO2_CRITICAL = 90.0   # SpO2 below this -> Critical
SPO2_WARNING = 94.0    # SpO2 below this -> Warning
HR_CRITICAL_HIGH = 130.0
HR_WARNING_HIGH = 100.0
HR_WARNING_LOW = 50.0
HR_CRITICAL_LOW = 40.0


@dataclass(frozen=True)
class RuleVerdict:
    level: Level
    reasons: list[str] = field(default_factory=list)


def evaluate_rules(heart_rate: float, spo2: float, silent_hypoxia: bool = False) -> RuleVerdict:
    level = Level.NORMAL
    reasons: list[str] = []

    def bump(new: Level, why: str) -> None:
        nonlocal level
        level = max(level, new)
        reasons.append(why)

    if spo2 < SPO2_CRITICAL:
        bump(Level.CRITICAL, f"SpO2 {spo2:.0f}% < {SPO2_CRITICAL:.0f}%")
    elif spo2 < SPO2_WARNING:
        bump(Level.WARNING, f"SpO2 {spo2:.0f}% < {SPO2_WARNING:.0f}%")

    if heart_rate > HR_CRITICAL_HIGH:
        bump(Level.CRITICAL, f"HR {heart_rate:.0f} > {HR_CRITICAL_HIGH:.0f} bpm")
    elif heart_rate > HR_WARNING_HIGH:
        bump(Level.WARNING, f"HR {heart_rate:.0f} > {HR_WARNING_HIGH:.0f} bpm")
    elif heart_rate < HR_CRITICAL_LOW:
        bump(Level.CRITICAL, f"HR {heart_rate:.0f} < {HR_CRITICAL_LOW:.0f} bpm")
    elif heart_rate < HR_WARNING_LOW:
        bump(Level.WARNING, f"HR {heart_rate:.0f} < {HR_WARNING_LOW:.0f} bpm")

    if silent_hypoxia:
        bump(Level.CRITICAL, "Silent hypoxia: SpO2 fell >=3% in 60 s with flat HR")

    return RuleVerdict(level, reasons)
