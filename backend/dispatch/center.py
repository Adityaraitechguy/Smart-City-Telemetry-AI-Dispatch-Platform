"""108 ambulance dispatch engine.

Hospital choice: nearest hospital with a free ICU bed; nearer hospitals with zero
beds are recorded as diversions. A pre-arrival alert reserves the bed at dispatch
time, before the ambulance arrives. Missions follow a strict state machine.
"""
from __future__ import annotations

import itertools
import time
from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Callable

from core.twin import AMBULANCE_STATIONS, HOSPITALS, HospitalSite
from dispatch.routing import Route, Router, haversine_km


class MissionState(str, Enum):
    DISPATCHED = "DISPATCHED"
    EN_ROUTE = "EN ROUTE (GREEN CORRIDOR)"
    ON_SCENE = "ON SCENE"
    TRANSPORTING = "TRANSPORTING TO ICU"
    COMPLETED = "COMPLETED"


TRANSITIONS: dict[MissionState, MissionState] = {
    MissionState.DISPATCHED: MissionState.EN_ROUTE,
    MissionState.EN_ROUTE: MissionState.ON_SCENE,
    MissionState.ON_SCENE: MissionState.TRANSPORTING,
    MissionState.TRANSPORTING: MissionState.COMPLETED,
}


class InvalidTransition(RuntimeError):
    pass


@dataclass
class HospitalState:
    site: HospitalSite
    available: int
    reserved: int = 0

    def to_dict(self) -> dict[str, Any]:
        s = self.site
        return {"id": s.id, "name": s.name, "short": s.short, "lat": s.lat, "lon": s.lon,
                "icu_total": s.icu_total, "icu_available": self.available,
                "icu_reserved": self.reserved,
                "icu_occupied": s.icu_total - self.available - self.reserved}


@dataclass
class Ambulance:
    callsign: str
    base: str
    lat: float
    lon: float
    status: str = "AVAILABLE"
    mission_id: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {"callsign": self.callsign, "base": self.base, "lat": round(self.lat, 5),
                "lon": round(self.lon, 5), "status": self.status, "mission_id": self.mission_id}


@dataclass
class Mission:
    id: str
    device_id: str
    zone_name: str
    patient: tuple[float, float]
    callsign: str
    hospital_id: str
    diverted_from: list[str]
    created_ts: float
    state: MissionState = MissionState.DISPATCHED
    history: list[dict[str, Any]] = field(default_factory=list)
    route_to_scene: Route | None = None
    route_to_hospital: Route | None = None
    progress: float = 0.0  # 0..1 within current state

    def advance(self, ts: float) -> MissionState:
        nxt = TRANSITIONS.get(self.state)
        if nxt is None:
            raise InvalidTransition(f"{self.state.value} is terminal")
        self.state = nxt
        self.progress = 0.0
        self.history.append({"state": nxt.value, "ts": ts})
        return nxt

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id, "device_id": self.device_id, "zone_name": self.zone_name,
            "patient": {"lat": self.patient[0], "lon": self.patient[1]},
            "callsign": self.callsign, "hospital_id": self.hospital_id,
            "diverted_from": self.diverted_from, "state": self.state.value,
            "progress": round(self.progress, 3), "history": self.history,
            "created_ts": self.created_ts,
            "route_to_scene": self.route_to_scene.to_dict() if self.route_to_scene else None,
            "route_to_hospital": self.route_to_hospital.to_dict() if self.route_to_hospital else None,
        }


def select_hospital(lat: float, lon: float, hospitals: list[HospitalState]) -> tuple[HospitalState | None, list[str]]:
    """Nearest hospital with a free ICU bed; returns (choice, nearer hospitals skipped for 0 beds)."""
    ranked = sorted(hospitals, key=lambda h: haversine_km(lat, lon, h.site.lat, h.site.lon))
    diverted: list[str] = []
    for h in ranked:
        if h.available > 0:
            return h, diverted
        diverted.append(h.site.id)
    return None, diverted


def _point_along(geom: list[tuple[float, float]], frac: float) -> tuple[float, float]:
    if not geom:
        raise ValueError("empty geometry")
    if len(geom) == 1 or frac <= 0:
        return geom[0]
    if frac >= 1:
        return geom[-1]
    seg = [haversine_km(*geom[i], *geom[i + 1]) for i in range(len(geom) - 1)]
    target = sum(seg) * frac
    for i, d in enumerate(seg):
        if target <= d and d > 0:
            f = target / d
            a, b = geom[i], geom[i + 1]
            return (a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f)
        target -= d
    return geom[-1]


class DispatchCenter:
    DISPATCH_HOLD_S = 4.0
    ON_SCENE_HOLD_S = 6.0
    MIN_LEG_S = 8.0
    DISCHARGE_EVERY_S = 60.0
    # After hand-over the patient is in hospital care; the wearable keeps streaming,
    # so the same device is not re-dispatched for this long (simulated seconds).
    IN_CARE_COOLDOWN_S = 600.0

    def __init__(self, router: Router, compression: float = 20.0,
                 clock: Callable[[], float] = time.time) -> None:
        self.router = router
        self.compression = compression
        self.clock = clock
        self.hospitals = {h.id: HospitalState(h, h.icu_available) for h in HOSPITALS}
        self.ambulances = {s.callsign: Ambulance(s.callsign, s.base, s.lat, s.lon)
                           for s in AMBULANCE_STATIONS}
        self.missions: dict[str, Mission] = {}
        self.pending: list[dict[str, Any]] = []
        self.outbox: list[dict[str, Any]] = []
        self._seq = itertools.count(1)
        self._discharge_acc = 0.0
        self._discharge_rr = itertools.cycle(sorted(self.hospitals))
        self.in_care_until: dict[str, float] = {}
        self._sim_clock = 0.0

    # ---------- queries ----------
    def active_for(self, device_id: str) -> Mission | None:
        for m in self.missions.values():
            if m.device_id == device_id and m.state != MissionState.COMPLETED:
                return m
        return None

    def has_pending(self, device_id: str) -> bool:
        return any(p["device_id"] == device_id for p in self.pending)

    # ---------- dispatch ----------
    async def request(self, device_id: str, zone_name: str, lat: float, lon: float) -> Mission | None:
        if self.active_for(device_id) or self.has_pending(device_id):
            return None
        if self.in_care_until.get(device_id, 0.0) > self._sim_clock:
            return None
        idle = [a for a in self.ambulances.values() if a.status == "AVAILABLE"]
        hospital, diverted = select_hospital(lat, lon, list(self.hospitals.values()))
        if not idle or hospital is None:
            self.pending.append({"device_id": device_id, "zone_name": zone_name, "lat": lat, "lon": lon})
            self._emit("dispatch_queued", {"device_id": device_id,
                       "reason": "no unit available" if not idle else "no ICU bed available"})
            return None

        amb = min(idle, key=lambda a: haversine_km(lat, lon, a.lat, a.lon))
        now = self.clock()
        mid = f"INC-{next(self._seq):04d}"
        # Claim unit and bed synchronously, before awaiting the network.
        amb.status, amb.mission_id = "ON MISSION", mid
        hospital.available -= 1
        hospital.reserved += 1
        m = Mission(mid, device_id, zone_name, (lat, lon), amb.callsign, hospital.site.id,
                    diverted, now, history=[{"state": MissionState.DISPATCHED.value, "ts": now}])
        self.missions[mid] = m
        m.route_to_scene = await self.router.route((amb.lat, amb.lon), (lat, lon))
        m.route_to_hospital = await self.router.route((lat, lon), (hospital.site.lat, hospital.site.lon))
        self._emit("pre_arrival", {
            "mission_id": mid, "hospital_id": hospital.site.id, "hospital": hospital.site.short,
            "callsign": amb.callsign, "device_id": device_id, "diverted_from": diverted,
            "eta_min": round((m.route_to_scene.eta_s + m.route_to_hospital.eta_s) / 60, 1),
            "message": f"Pre-arrival alert: ICU bed reserved at {hospital.site.short}",
        })
        self._emit("mission_update", m.to_dict())
        return m

    # ---------- simulation tick ----------
    def _leg_seconds(self, m: Mission) -> float:
        if m.state == MissionState.DISPATCHED:
            return self.DISPATCH_HOLD_S
        if m.state == MissionState.ON_SCENE:
            return self.ON_SCENE_HOLD_S
        route = m.route_to_scene if m.state == MissionState.EN_ROUTE else m.route_to_hospital
        if route is None:
            return self.MIN_LEG_S
        return max(self.MIN_LEG_S, route.eta_s / self.compression)

    def tick(self, dt: float, speed: float = 1.0) -> None:
        now = self.clock()
        self._sim_clock += dt * speed
        for m in list(self.missions.values()):
            if m.state == MissionState.COMPLETED or m.route_to_scene is None:
                continue
            m.progress = min(1.0, m.progress + dt * speed / self._leg_seconds(m))
            amb = self.ambulances[m.callsign]
            if m.state == MissionState.EN_ROUTE:
                amb.lat, amb.lon = _point_along(m.route_to_scene.geometry, m.progress)
            elif m.state == MissionState.TRANSPORTING and m.route_to_hospital:
                amb.lat, amb.lon = _point_along(m.route_to_hospital.geometry, m.progress)
            if m.progress >= 1.0:
                new = m.advance(now)
                if new == MissionState.COMPLETED:
                    h = self.hospitals[m.hospital_id]
                    h.reserved = max(0, h.reserved - 1)  # reserved bed becomes occupied
                    amb.lat, amb.lon = h.site.lat, h.site.lon
                    amb.status, amb.mission_id = "AVAILABLE", None
                    self.in_care_until[m.device_id] = self._sim_clock + self.IN_CARE_COOLDOWN_S
                self._emit("mission_update", m.to_dict())

        # Simulated discharges keep the bed board moving.
        self._discharge_acc += dt * speed
        if self._discharge_acc >= self.DISCHARGE_EVERY_S:
            self._discharge_acc = 0.0
            for _ in range(len(self.hospitals)):
                h = self.hospitals[next(self._discharge_rr)]
                if h.site.id == "stanley":
                    continue  # kept full so diversion stays demonstrable
                if h.available + h.reserved < h.site.icu_total:
                    h.available += 1
                    self._emit("bed_update", {"hospital_id": h.site.id, "change": +1})
                    break

    async def retry_pending(self) -> None:
        if not self.pending:
            return
        queue, self.pending = self.pending, []
        for p in queue:
            await self.request(p["device_id"], p["zone_name"], p["lat"], p["lon"])

    def _emit(self, kind: str, payload: dict[str, Any]) -> None:
        self.outbox.append({"kind": kind, "ts": self.clock(), "payload": payload})

    def drain(self) -> list[dict[str, Any]]:
        out, self.outbox = self.outbox, []
        return out

    def snapshot(self) -> dict[str, Any]:
        return {
            "hospitals": [h.to_dict() for h in self.hospitals.values()],
            "ambulances": [a.to_dict() for a in self.ambulances.values()],
            "missions": [m.to_dict() for m in sorted(self.missions.values(),
                                                     key=lambda x: x.created_ts, reverse=True)[:20]],
            "routing_mode": self.router.mode,
        }
