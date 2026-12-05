# Chennai Smart City Command System

AI-based smart health monitoring **research prototype**. A simulated IoT fleet streams vitals to a
FastAPI backend, a dual-layer risk engine flags silent hypoxia and other risks, a 108 ambulance
dispatch engine routes Critical patients to a hospital with a free ICU bed, and a React command
dashboard shows it all live.

> Research prototype · simulated data · not a certified medical device · no clinical validation.
> All vitals, zone risk profiles, AQI values and ICU bed counts are invented simulation settings.

## Run it (three terminals, one command each)

Prerequisites: Python 3.11+, Node 18+.

```bash
# 0. one-time setup
cd backend && pip install -r requirements.txt && cd ..
cd frontend && npm install && cd ..

# 1. Backend API + WebSocket  ->  http://localhost:8000  (OpenAPI docs at /docs)
cd backend && uvicorn api.main:app --reload --port 8000

# 2. IoT simulator: 20 nodes at 1 Hz
cd backend && python -m simulator.run --api http://localhost:8000

# 3. Dashboard  ->  http://localhost:5173
cd frontend && npm run dev
```

Tests:

```bash
cd backend && pytest          # 17 cases; writes reports/test_report.json for the Verification view
cd frontend && npm test       # Vitest: KPI ribbon, status badge, alert feed
```

The first backend start trains the Random Forest on simulated sessions (about one second) and caches
it in `backend/engine/artifacts/`. Copy `backend/.env.example` to `backend/.env` to change settings;
SMTP email stays off unless `EMAIL_ENABLED=true` and the `SMTP_*` values are set.

## Architecture

```mermaid
flowchart LR
  subgraph SIM["IoT simulator (simulator/run.py)"]
    N["20 virtual ESP32 + MAX30102 nodes<br/>4 GCC zones · 1 Hz"]
  end
  subgraph API["FastAPI backend (api/main.py)"]
    I["Ingestion<br/>POST /api/v1/telemetry"]
    F["Filter<br/>3-sample rolling median"]
    subgraph RE["Risk engine"]
      L1["Layer 1<br/>clinical threshold rules<br/>+ silent hypoxia rule"]
      L2["Layer 2<br/>Random Forest, 60 s window"]
      A["Arbitration<br/>most severe wins"]
    end
    T["Throttle<br/>1 alert / device / 120 s"]
    D["Dispatch (108)<br/>nearest free ICU · OSRM / Haversine"]
    DB[("SQLite audit trail")]
    WS["WebSocket /ws/live"]
  end
  UI["React dashboard<br/>Inspector · Command Center · Verification"]

  N -- JSON --> I --> F --> L1 & L2 --> A --> T --> D --> WS --> UI
  F & A & T & D -.-> DB
  UI -- "REST: history, audit, controls, inject" --> API
  SIM -- "polls /sim/control (speed, scenario, events)" --> API
```

Pipeline: Sensor → Ingestion → Filter → Risk Engine → Throttle → Dispatch → WebSocket → Dashboard.

## Repository layout

```
backend/
  api/          FastAPI app, REST + WebSocket, request schemas
  core/         config (.env), Chennai digital twin, SQLite audit DB, SMTP notifier
  engine/       median filter, silent hypoxia rule, Layer 1 rules, features, Random Forest,
                arbitration, throttle, session partitioning, per-device pipeline
  dispatch/     OSRM router with Haversine fallback, 108 dispatch center + mission state machine
  simulator/    signal physics (shared with model training) and the 20-node fleet runner
  tests/        17 pytest cases + report writer (conftest.py)
frontend/
  src/components  layout shell, KPI ribbon, map, alert feed, incident card, charts, shadcn-style ui/
  src/views       ClinicalInspector, CommandCenter, Verification
  src/store       Zustand live state (WebSocket) + navigation
  src/lib         API client, WebSocket hook, types, status metadata
  tailwind.config.ts  design tokens: every colour comes from here
```

## How the pieces behave

**Digital twin.** Four Greater Chennai Corporation zones with simulated profiles: North Industrial
Belt (high, hypoxia-prone), Central Core (mixed, tachycardia and noise), South IT Corridor (low),
Coastal & Senior Living Belt (elevated, silent hypoxia watch). Nodes drift into episodes at
zone-specific rates and recover after 2–4 minutes. "Inject Ennore smog spike" pushes every node within
7 km of Ennore into severe silent hypoxia and raises local AQI for 5 minutes.

**Signal safeguards.** A causal 3-sample rolling median removes isolated motion spikes. The silent
hypoxia rule fires when SpO2 falls ≥ 3 points within 60 s while the heart-rate range stays under
10 bpm (needs ≥ 30 s of history).

**Dual-layer risk engine.**
- Layer 1 rules (prototype thresholds, not validated cut-offs): SpO2 < 94 Warning, < 90 Critical;
  HR > 100 or < 50 Warning, > 130 or < 40 Critical; silent hypoxia flag → Critical.
- Layer 2 Random Forest on the trailing 60 s window using mean, std and slope of HR and SpO2 plus the
  HR/SpO2 ratio. It abstains (Normal, "warming up") until 45 s of history exists.
- Arbitration: `max(Layer 1, Layer 2)` with Normal < Warning < Critical.

**Throttling and audit.** One alert per device per 120 s; an escalation (Warning → Critical) is let
through. Suppressed alerts are still written to SQLite as `Throttled (Suppressed)`. Every reading and
every decision is logged; dispatch, pre-arrival, injection and control changes go to an `events` table.

**108 dispatch.** A Critical alert dispatches once Critical has persisted for 5 consecutive readings
(so a glitch that survives the median filter does not send an ambulance). The nearest idle unit
(callsigns like `TN-01-G-1084`) goes to the nearest hospital with a free ICU bed; nearer hospitals at
zero beds are recorded as diversions (Stanley starts full so this is visible). A pre-arrival alert
reserves the bed at dispatch time. Missions run
`DISPATCHED → EN ROUTE (GREEN CORRIDOR) → ON SCENE → TRANSPORTING TO ICU`, replayed 20× faster than
the traffic-adjusted ETA. Routing uses the public OSRM server and falls back to Haversine distance ×
1.35 at 32 km/h when OSRM is unreachable (the dashboard then shows a "Fallback routing" chip). After
hand-over the device is not re-dispatched for 10 simulated minutes.

## API

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/v1/telemetry` | Ingest one reading |
| GET | `/api/v1/nodes` | Latest state of all 20 nodes |
| GET | `/api/v1/nodes/{id}/history?seconds=180` | Raw + filtered samples (in memory, ≤ 5 min) |
| GET | `/api/v1/alerts` | Recent raised alerts |
| GET | `/api/v1/hospitals` | ICU beds (available / reserved / occupied) |
| GET | `/api/v1/ambulances` | Units, missions, routing mode |
| POST | `/api/v1/events/inject` | `{"preset": "ennore_smog_spike"}` |
| GET | `/api/v1/verification` | pytest report + Layer 2 evaluation |
| GET | `/api/v1/audit` | Paged audit log (`status`, `level`, `device_id`, `page`) |
| GET/PATCH | `/api/v1/sim/control` | Scenario mode, speed, throttle and email toggles |
| GET | `/api/v1/zones`, `/api/v1/events`, `/api/v1/health` | Twin, active events, health |
| WS | `/ws/live` | `snapshot` on connect, then `tick` (1 s), `alert`, `alert_update`, `mission_update`, `pre_arrival`, `event` |

## What the tests measure (and what they don't)

`pytest` runs 17 cases: filtering (3), silent hypoxia rule (3), throttling (3), clinical rules (2),
Random Forest (2), arbitration (2), session partitioning (2). The model is trained and evaluated on
**simulated** sessions split by session (stratified by scenario, no session on both sides). On the
current seed the held-out critical recall is **99.2%** (119 of 120 Critical windows) with 0 session
leakage; the Verification view shows whatever the latest run measured. Because the data comes from
the same generator the model is trained on, these numbers only show the pipeline is wired correctly.
They are not evidence of clinical accuracy.

## Design system notes

Light theme only. Tokens live in `frontend/tailwind.config.ts`. The brief's status hues
(`#059669`, `#D97706`, `#EA580C`) and accent (`#0284C7`) measure 3.2–4.1:1 on white, so they are used
for fills, icons, map markers and chart lines (≥ 3:1 for graphics). Text uses darker `ink` variants
(`#047857`, `#B45309`, `#C2410C`, `#B91C1C`, `#0369A1`) that measure ≥ 4.5:1 on white and on their soft
tints, and primary buttons use `#0369A1` so white labels pass. Status is always shown with an icon
or text, and map markers use shape as well as colour (circle, triangle, diamond).
