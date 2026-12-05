"""IoT fleet simulator: 20 virtual ESP32 + MAX30102 nodes POSTing at 1 Hz.

Run from /backend:  python -m simulator.run --api http://localhost:8000
The simulator polls /api/v1/sim/control for speed, scenario mode and live events
(e.g. the Ennore smog spike) so the dashboard controls drive the stream.
"""
from __future__ import annotations

import argparse
import asyncio
import logging
import time
from dataclasses import dataclass

import httpx
import numpy as np

from core.twin import NODES, ZONE_BY_NAME, NodeSite
from dispatch.routing import haversine_km
from simulator.signals import SCENARIOS, Patient, sample

log = logging.getLogger("simulator")
EPISODE_S = (120.0, 240.0)


@dataclass
class VirtualNode:
    site: NodeSite
    patient: Patient
    rng: np.random.Generator
    episode_end: float = 0.0
    forced_by_event: str | None = None

    def aqi(self, events: list[dict], t: float) -> float:
        zone = ZONE_BY_NAME[self.site.zone_name]
        aqi = zone.base_aqi + 15 * np.sin(t / 300 + sum(map(ord, self.site.device_id)) % 7) + self.rng.normal(0, 6)
        for ev in events:
            d = haversine_km(self.site.lat, self.site.lon, ev["lat"], ev["lon"])
            if d <= ev["radius_km"]:
                aqi += ev["aqi_boost"] * (1 - d / ev["radius_km"] * 0.5)
        return float(np.clip(aqi, 10, 500))


class Fleet:
    def __init__(self, api: str, seed: int = 2024) -> None:
        self.api = api.rstrip("/")
        root = np.random.default_rng(seed)
        self.nodes = [
            VirtualNode(site, Patient.random(r), r)
            for site in NODES
            for r in [np.random.default_rng(root.integers(1 << 31))]
        ]
        self.control: dict = {"scenario_mode": "auto", "speed": 1.0, "events": []}
        self.t = time.time()  # simulated sensor clock, advances 1 s per sample
        # Seed a little activity so the dashboard is not idle at start.
        self.nodes[0].patient.set_scenario("silent_hypoxia", self.t, self.nodes[0].rng)
        self.nodes[0].episode_end = self.t + 200
        self.nodes[7].patient.set_scenario("tachycardia", self.t, self.nodes[7].rng)
        self.nodes[7].episode_end = self.t + 150

    def _update_scenario(self, n: VirtualNode) -> None:
        mode = self.control.get("scenario_mode", "auto")
        p = n.patient
        if mode != "auto":
            if p.scenario != mode:
                p.set_scenario(mode, self.t, n.rng)
            return

        # Live events override zone profiles for nodes inside the affected radius.
        for ev in self.control.get("events", []):
            if haversine_km(n.site.lat, n.site.lon, ev["lat"], ev["lon"]) <= ev["radius_km"]:
                if n.forced_by_event != ev["id"]:
                    n.forced_by_event = ev["id"]
                    p.set_scenario(ev.get("scenario", "silent_hypoxia"), self.t, n.rng, severe=True)
                    n.episode_end = self.t + ev["duration_s"]
                return

        if p.scenario != "normal" and self.t >= n.episode_end:
            p.set_scenario("normal", self.t, n.rng)
            n.forced_by_event = None
        elif p.scenario == "normal":
            zone = ZONE_BY_NAME[n.site.zone_name]
            for scenario, per_min in zone.onset_per_min.items():
                if n.rng.random() < per_min / 60.0:
                    p.set_scenario(scenario, self.t, n.rng)
                    n.episode_end = self.t + n.rng.uniform(*EPISODE_S)
                    break

    def payload(self, n: VirtualNode) -> dict:
        self._update_scenario(n)
        hr, spo2 = sample(n.patient, self.t, n.rng)
        return {
            "device_id": n.site.device_id, "timestamp": round(self.t, 3),
            "heart_rate": hr, "spo2": spo2, "scenario": n.patient.scenario,
            "zone_name": n.site.zone_name, "lat": n.site.lat, "lon": n.site.lon,
            "local_aqi": round(n.aqi(self.control.get("events", []), self.t), 1),
        }

    async def poll_control(self, client: httpx.AsyncClient) -> None:
        while True:
            try:
                r = await client.get(f"{self.api}/api/v1/sim/control")
                if r.status_code == 200:
                    self.control = r.json()
            except httpx.HTTPError:
                pass
            await asyncio.sleep(2.0)

    async def run(self) -> None:
        async with httpx.AsyncClient(timeout=5.0) as client:
            asyncio.create_task(self.poll_control(client))
            sent = errors = 0
            last_report = time.monotonic()
            while True:
                start = time.monotonic()
                batch = [self.payload(n) for n in self.nodes]
                results = await asyncio.gather(
                    *(client.post(f"{self.api}/api/v1/telemetry", json=b) for b in batch),
                    return_exceptions=True,
                )
                for res in results:
                    if isinstance(res, Exception) or res.status_code >= 400:
                        errors += 1
                    else:
                        sent += 1
                self.t += 1.0
                if time.monotonic() - last_report > 10:
                    log.info("sent=%d errors=%d speed=%.1fx mode=%s events=%d", sent, errors,
                             self.control.get("speed", 1.0), self.control.get("scenario_mode"),
                             len(self.control.get("events", [])))
                    last_report = time.monotonic()
                interval = 1.0 / max(0.5, float(self.control.get("speed", 1.0)))
                await asyncio.sleep(max(0.0, interval - (time.monotonic() - start)))


def main() -> None:
    ap = argparse.ArgumentParser(description="Chennai IoT fleet simulator (simulated data)")
    ap.add_argument("--api", default="http://localhost:8000")
    ap.add_argument("--seed", type=int, default=2024)
    args = ap.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    log.info("Starting %d nodes -> %s (scenarios: %s)", len(NODES), args.api, ", ".join(SCENARIOS))
    try:
        asyncio.run(Fleet(args.api, args.seed).run())
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
