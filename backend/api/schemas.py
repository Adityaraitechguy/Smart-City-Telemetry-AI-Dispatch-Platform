"""Request/response models for the REST API."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

Scenario = Literal["normal", "tachycardia", "silent_hypoxia", "motion_artifact"]
ScenarioMode = Literal["auto", "normal", "tachycardia", "silent_hypoxia", "motion_artifact"]


class TelemetryIn(BaseModel):
    device_id: str = Field(min_length=1, max_length=64)
    timestamp: float = Field(description="Unix epoch seconds (simulated sensor clock)")
    heart_rate: float = Field(ge=0, le=300)
    spo2: float = Field(ge=0, le=100)
    scenario: Scenario | None = None
    zone_name: str
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)
    local_aqi: float = Field(ge=0, le=1000)


class TelemetryOut(BaseModel):
    device_id: str
    final: str
    alert_status: str
    silent_hypoxia: bool


class SimControl(BaseModel):
    scenario_mode: ScenarioMode = "auto"
    speed: float = Field(default=1.0, ge=0.5, le=5.0)
    throttle_enabled: bool = True
    email_enabled: bool = False


class SimControlPatch(BaseModel):
    scenario_mode: ScenarioMode | None = None
    speed: float | None = Field(default=None, ge=0.5, le=5.0)
    throttle_enabled: bool | None = None
    email_enabled: bool | None = None


class InjectEvent(BaseModel):
    preset: Literal["ennore_smog_spike"] = "ennore_smog_spike"
