"""Chennai digital twin: zones, sensor nodes, hospitals and ambulance stations.

Every number here is a SIMULATION SETTING. Zone risk profiles, AQI baselines and ICU
bed counts are invented for the prototype and do not describe real populations or
real hospital capacity.
"""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Zone:
    name: str
    code: str
    risk: str
    description: str
    base_aqi: int
    # Episode onset probability per node per minute, by scenario.
    onset_per_min: dict[str, float]


ZONES: tuple[Zone, ...] = (
    Zone(
        "North Industrial Belt", "N", "high",
        "Industrial emissions; hypoxia-prone (simulated profile)", 185,
        {"silent_hypoxia": 0.10, "tachycardia": 0.03, "motion_artifact": 0.05},
    ),
    Zone(
        "Central Core", "C", "mixed",
        "Dense traffic; tachycardia and signal noise (simulated profile)", 140,
        {"silent_hypoxia": 0.02, "tachycardia": 0.08, "motion_artifact": 0.10},
    ),
    Zone(
        "South IT Corridor", "S", "low",
        "Lower risk; mostly normal readings (simulated profile)", 85,
        {"silent_hypoxia": 0.01, "tachycardia": 0.01, "motion_artifact": 0.03},
    ),
    Zone(
        "Coastal & Senior Living Belt", "B", "elevated",
        "Older residents; silent hypoxia watch (simulated profile)", 110,
        {"silent_hypoxia": 0.07, "tachycardia": 0.02, "motion_artifact": 0.03},
    ),
)
ZONE_BY_NAME = {z.name: z for z in ZONES}


@dataclass(frozen=True)
class NodeSite:
    device_id: str
    zone_name: str
    locality: str
    lat: float
    lon: float


def _nodes() -> tuple[NodeSite, ...]:
    raw = {
        "North Industrial Belt": [
            ("Ennore", 13.2130, 80.3130), ("Kathivakkam", 13.2040, 80.3150),
            ("Ernavur", 13.1930, 80.3050), ("Manali", 13.1660, 80.2650),
            ("Tiruvottiyur", 13.1640, 80.3000), ("Madhavaram", 13.1480, 80.2310),
        ],
        "Central Core": [
            ("Egmore", 13.0780, 80.2610), ("T. Nagar", 13.0418, 80.2341),
            ("Nungambakkam", 13.0600, 80.2420), ("Park Town", 13.0830, 80.2750),
            ("Kilpauk", 13.0850, 80.2420),
        ],
        "South IT Corridor": [
            ("Perungudi", 12.9650, 80.2460), ("Thoraipakkam", 12.9370, 80.2330),
            ("Sholinganallur", 12.9010, 80.2279), ("Siruseri", 12.8260, 80.2180),
        ],
        "Coastal & Senior Living Belt": [
            ("Besant Nagar", 13.0003, 80.2667), ("Adyar", 13.0067, 80.2570),
            ("Mylapore", 13.0339, 80.2687), ("Thiruvanmiyur", 12.9830, 80.2594),
            ("Santhome", 13.0330, 80.2780),
        ],
    }
    out: list[NodeSite] = []
    for zone_name, sites in raw.items():
        code = ZONE_BY_NAME[zone_name].code
        for i, (loc, lat, lon) in enumerate(sites, start=1):
            out.append(NodeSite(f"ESP32-{code}{i:02d}", zone_name, loc, lat, lon))
    return tuple(out)


NODES: tuple[NodeSite, ...] = _nodes()
NODE_BY_ID = {n.device_id: n for n in NODES}


@dataclass(frozen=True)
class HospitalSite:
    id: str
    name: str
    short: str
    lat: float
    lon: float
    icu_total: int
    icu_available: int  # simulated starting value


HOSPITALS: tuple[HospitalSite, ...] = (
    HospitalSite("rgggh", "Rajiv Gandhi Government General Hospital", "RGGGH", 13.0815, 80.2775, 12, 5),
    HospitalSite("apollo", "Apollo Hospitals, Greams Road", "Apollo Greams Rd", 13.0628, 80.2525, 10, 3),
    HospitalSite("miot", "MIOT International", "MIOT", 13.0197, 80.1857, 8, 3),
    HospitalSite("kauvery", "Kauvery Hospital, Alwarpet", "Kauvery Alwarpet", 13.0337, 80.2526, 6, 2),
    HospitalSite("sims", "SIMS Hospital, Vadapalani", "SIMS Vadapalani", 13.0510, 80.2120, 8, 3),
    HospitalSite("ghc", "Gleneagles Global Health City", "Global Health City", 12.8985, 80.2006, 10, 4),
    # Starts at 0 free beds so the diversion logic is visible for North-belt incidents.
    HospitalSite("stanley", "Government Stanley Hospital", "Stanley", 13.1067, 80.2847, 8, 0),
)


@dataclass(frozen=True)
class AmbulanceStation:
    callsign: str
    base: str
    lat: float
    lon: float


AMBULANCE_STATIONS: tuple[AmbulanceStation, ...] = (
    AmbulanceStation("TN-01-G-1084", "Tondiarpet", 13.1260, 80.2880),
    AmbulanceStation("TN-01-G-1102", "Egmore", 13.0732, 80.2609),
    AmbulanceStation("TN-01-G-1127", "Adyar", 13.0063, 80.2574),
    AmbulanceStation("TN-01-G-1139", "Sholinganallur", 12.9010, 80.2279),
    AmbulanceStation("TN-01-G-1156", "Vadapalani", 13.0500, 80.2121),
    AmbulanceStation("TN-01-G-1171", "Manali", 13.1667, 80.2617),
)

# Live-event presets the dashboard can inject.
EVENT_PRESETS: dict[str, dict] = {
    "ennore_smog_spike": {
        "label": "Ennore smog spike",
        "lat": 13.2167,
        "lon": 80.3200,
        "radius_km": 7.0,
        "aqi_boost": 160,
        "duration_s": 300,
        "scenario": "silent_hypoxia",
    }
}
