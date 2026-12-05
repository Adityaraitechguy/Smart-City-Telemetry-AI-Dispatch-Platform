"""Road routing via the public OSRM API, with a Haversine fallback.

ETAs are traffic-adjusted with a simple time-of-day factor (simulation setting).
"""
from __future__ import annotations

import logging
import math
import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone

import httpx

log = logging.getLogger(__name__)
IST = timezone(timedelta(hours=5, minutes=30))
EARTH_R_KM = 6371.0088
ROAD_TORTUOSITY = 1.35       # straight-line -> road distance, fallback only
FALLBACK_SPEED_KMH = 32.0    # urban ambulance free-flow speed, fallback only
GREEN_CORRIDOR_FACTOR = 0.8  # signal pre-emption shortens travel time


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * EARTH_R_KM * math.asin(math.sqrt(a))


def traffic_factor(when: datetime | None = None) -> float:
    """Chennai-style peaks (simulated): morning 8-11, evening 17-21 IST."""
    h = (when or datetime.now(IST)).astimezone(IST).hour
    if 8 <= h < 11 or 17 <= h < 21:
        return 1.6
    if 11 <= h < 17:
        return 1.3
    if 21 <= h < 23 or 6 <= h < 8:
        return 1.15
    return 1.0


@dataclass
class Route:
    distance_km: float
    base_duration_s: float
    eta_s: float
    geometry: list[tuple[float, float]] = field(default_factory=list)  # (lat, lon)
    source: str = "haversine"  # "osrm" | "haversine"

    def to_dict(self) -> dict:
        return {
            "distance_km": round(self.distance_km, 2),
            "eta_min": round(self.eta_s / 60, 1),
            "source": self.source,
            "geometry": [[round(a, 5), round(b, 5)] for a, b in self.geometry],
        }


def _straight_line(a: tuple[float, float], b: tuple[float, float], n: int = 24) -> list[tuple[float, float]]:
    return [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n + 1)]


def fallback_route(a: tuple[float, float], b: tuple[float, float], tf: float) -> Route:
    km = haversine_km(*a, *b) * ROAD_TORTUOSITY
    base = km / FALLBACK_SPEED_KMH * 3600
    return Route(km, base, base * tf * GREEN_CORRIDOR_FACTOR, _straight_line(a, b), "haversine")


class Router:
    def __init__(self, base_url: str, enabled: bool = True, timeout_s: float = 2.5,
                 cooldown_s: float = 60.0) -> None:
        self.base_url = base_url.rstrip("/")
        self.enabled = enabled
        self.timeout_s = timeout_s
        self.cooldown_s = cooldown_s
        self._down_until = 0.0
        self.last_source = "osrm" if enabled else "haversine"

    @property
    def mode(self) -> str:
        return "osrm" if self.last_source == "osrm" else "fallback"

    async def route(self, a: tuple[float, float], b: tuple[float, float]) -> Route:
        tf = traffic_factor()
        if self.enabled and time.monotonic() >= self._down_until:
            try:
                r = await self._osrm(a, b, tf)
                self.last_source = "osrm"
                return r
            except Exception as exc:
                log.info("OSRM unreachable (%s); using Haversine fallback", type(exc).__name__)
                self._down_until = time.monotonic() + self.cooldown_s
        self.last_source = "haversine"
        return fallback_route(a, b, tf)

    async def _osrm(self, a: tuple[float, float], b: tuple[float, float], tf: float) -> Route:
        url = (f"{self.base_url}/route/v1/driving/{a[1]},{a[0]};{b[1]},{b[0]}"
               "?overview=simplified&geometries=geojson")
        async with httpx.AsyncClient(timeout=self.timeout_s) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            data = resp.json()
        if data.get("code") != "Ok" or not data.get("routes"):
            raise RuntimeError(f"OSRM error: {data.get('code')}")
        best = data["routes"][0]
        geom = [(lat, lon) for lon, lat in best["geometry"]["coordinates"]]
        base = float(best["duration"])
        return Route(float(best["distance"]) / 1000, base, base * tf * GREEN_CORRIDOR_FACTOR, geom, "osrm")
