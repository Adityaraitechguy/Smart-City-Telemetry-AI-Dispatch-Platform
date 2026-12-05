"""Per-device processing: Filter -> Risk engine (L1 + L2) -> Arbitration -> Throttle.

Dispatch and broadcasting are handled by the API layer using the returned Decision.
"""
from __future__ import annotations

from collections import deque
from dataclasses import dataclass, field
from typing import Any

from engine.arbitration import arbitrate
from engine.filters import RollingMedian
from engine.hypoxia import check_silent_hypoxia
from engine.levels import Level
from engine.model import RiskModel
from engine.rules import evaluate_rules
from engine.throttle import RAISED, AlertThrottle

HISTORY = 300      # samples kept in memory per device (~5 min at 1 Hz)
WINDOW_S = 60.0


@dataclass
class DeviceState:
    device_id: str
    zone_name: str
    lat: float
    lon: float
    f_hr: RollingMedian = field(default_factory=lambda: RollingMedian(3))
    f_spo2: RollingMedian = field(default_factory=lambda: RollingMedian(3))
    history: deque = field(default_factory=lambda: deque(maxlen=HISTORY))
    last: dict[str, Any] = field(default_factory=dict)

    def window(self) -> list[tuple[float, float, float]]:
        if not self.history:
            return []
        t_end = self.history[-1]["ts"]
        return [(h["ts"], h["hr_filtered"], h["spo2_filtered"])
                for h in self.history if h["ts"] >= t_end - WINDOW_S]


@dataclass
class Decision:
    device_id: str
    zone_name: str
    ts: float
    hr_raw: float
    spo2_raw: float
    hr_filtered: float
    spo2_filtered: float
    local_aqi: float
    scenario: str | None
    layer1: Level
    layer1_reasons: list[str]
    layer2: Level
    layer2_probabilities: dict[str, float] | None
    layer2_note: str
    final: Level
    silent_hypoxia: bool
    spo2_drop_60s: float
    hr_variation_60s: float
    alert_status: str

    @property
    def alert_raised(self) -> bool:
        return self.alert_status == RAISED

    def node_view(self, lat: float, lon: float) -> dict[str, Any]:
        return {
            "device_id": self.device_id, "zone_name": self.zone_name, "lat": lat, "lon": lon,
            "ts": self.ts, "status": self.final.label,
            "heart_rate": self.hr_filtered, "spo2": self.spo2_filtered,
            "heart_rate_raw": self.hr_raw, "spo2_raw": self.spo2_raw,
            "local_aqi": self.local_aqi, "scenario": self.scenario,
            "silent_hypoxia": self.silent_hypoxia,
            "verdict": {
                "layer1": {"level": self.layer1.label, "reasons": self.layer1_reasons},
                "layer2": {"level": self.layer2.label, "probabilities": self.layer2_probabilities,
                           "note": self.layer2_note},
                "final": self.final.label,
                "spo2_drop_60s": self.spo2_drop_60s,
                "hr_variation_60s": self.hr_variation_60s,
            },
        }


class RiskPipeline:
    def __init__(self, model: RiskModel, throttle: AlertThrottle) -> None:
        self.model = model
        self.throttle = throttle
        self.devices: dict[str, DeviceState] = {}

    def device(self, device_id: str, zone_name: str, lat: float, lon: float) -> DeviceState:
        st = self.devices.get(device_id)
        if st is None:
            st = self.devices[device_id] = DeviceState(device_id, zone_name, lat, lon)
        st.zone_name, st.lat, st.lon = zone_name, lat, lon
        return st

    def process(self, *, device_id: str, ts: float, heart_rate: float, spo2: float,
                zone_name: str, lat: float, lon: float, local_aqi: float,
                scenario: str | None = None) -> Decision:
        st = self.device(device_id, zone_name, lat, lon)
        # A clock jump backwards (simulator restart) invalidates the window.
        if st.history and ts <= st.history[-1]["ts"]:
            st.history.clear()
        hr_f = st.f_hr.update(heart_rate)
        spo2_f = st.f_spo2.update(spo2)
        st.history.append({"ts": ts, "hr_raw": heart_rate, "spo2_raw": spo2,
                           "hr_filtered": hr_f, "spo2_filtered": spo2_f})
        window = st.window()

        hyp = check_silent_hypoxia(window)
        l1 = evaluate_rules(hr_f, spo2_f, hyp.flag)
        l2 = self.model.predict(window)
        final = arbitrate(l1.level, l2.level)
        status = self.throttle.check(device_id, final, ts)
        st.history[-1]["status"] = final.label

        return Decision(
            device_id, zone_name, ts, heart_rate, spo2, hr_f, spo2_f, local_aqi, scenario,
            l1.level, l1.reasons, l2.level, l2.probabilities, l2.note, final,
            hyp.flag, hyp.spo2_drop, hyp.hr_variation, status,
        )
