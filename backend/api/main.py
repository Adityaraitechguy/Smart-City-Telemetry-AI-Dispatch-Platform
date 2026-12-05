"""FastAPI app: ingestion, REST API and the /ws/live WebSocket.

Pipeline: Ingestion -> Filter -> Risk Engine -> Throttle -> Dispatch -> WebSocket.
Run:  uvicorn api.main:app --reload --port 8000   (from /backend)
"""
from __future__ import annotations

import asyncio
import contextlib
import itertools
import json
import logging
import time
from collections import deque
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from api.schemas import InjectEvent, SimControl, SimControlPatch, TelemetryIn, TelemetryOut
from core.config import Settings, settings
from core.db import AuditDB
from core.notifier import EmailNotifier
from core.twin import EVENT_PRESETS, HOSPITALS, NODE_BY_ID, NODES, ZONE_BY_NAME, ZONES
from dispatch.center import DispatchCenter
from dispatch.routing import Router
from engine.levels import Level
from engine.model import RiskModel
from engine.pipeline import Decision, RiskPipeline
from engine.throttle import AlertThrottle

log = logging.getLogger("command")
STALE_AFTER_S = 10.0
# Dispatch only after Critical persists for this many consecutive samples, so a brief
# sensor glitch that slips past the 3-sample median filter does not send an ambulance.
DISPATCH_CONFIRM_SAMPLES = 5


class LiveHub:
    """Tracks WebSocket clients and fans out JSON messages."""

    def __init__(self) -> None:
        self.clients: set[WebSocket] = set()

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        self.clients.add(ws)

    def disconnect(self, ws: WebSocket) -> None:
        self.clients.discard(ws)

    async def broadcast(self, message: dict[str, Any]) -> None:
        if not self.clients:
            return
        data = json.dumps(message, default=str)
        dead = []
        for ws in list(self.clients):
            try:
                await ws.send_text(data)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)


class Runtime:
    def __init__(self, cfg: Settings, db_path: str | None = None) -> None:
        self.cfg = cfg
        self.db = AuditDB(db_path or cfg.db_path)
        self.model = RiskModel.load_or_train(cfg.model_path)
        self.throttle = AlertThrottle(cfg.throttle_seconds)
        self.pipeline = RiskPipeline(self.model, self.throttle)
        self.router = Router(cfg.osrm_url, cfg.osrm_enabled, cfg.osrm_timeout_s)
        self.dispatch = DispatchCenter(self.router, cfg.demo_time_compression)
        self.notifier = EmailNotifier(cfg)
        self.control = SimControl(email_enabled=self.notifier.enabled)
        self.hub = LiveHub()
        self.nodes: dict[str, dict[str, Any]] = {}
        self.received_at: dict[str, float] = {}
        self.dirty: set[str] = set()
        self.alerts: deque[dict[str, Any]] = deque(maxlen=200)
        self.events: list[dict[str, Any]] = []
        self._alert_seq = itertools.count(1)
        self._event_seq = itertools.count(1)
        self._decision_by_alert: dict[str, int] = {}
        self.crit_streak: dict[str, int] = {}
        self._tasks: set[asyncio.Task] = set()
        self.started_at = time.time()

    # ----- node views -----
    def node_list(self) -> list[dict[str, Any]]:
        now = time.time()
        out = []
        for site in NODES:
            view = self.nodes.get(site.device_id)
            base = {"device_id": site.device_id, "zone_name": site.zone_name,
                    "locality": site.locality, "lat": site.lat, "lon": site.lon}
            if view is None:
                out.append({**base, "status": "Offline", "stale": True})
            else:
                stale = now - self.received_at.get(site.device_id, 0) > STALE_AFTER_S
                out.append({**view, "locality": site.locality, "stale": stale})
        return out

    def active_events(self) -> list[dict[str, Any]]:
        now = time.time()
        self.events = [e for e in self.events if e["expires_at"] > now]
        return self.events

    # ----- ingestion -----
    async def ingest(self, t: TelemetryIn) -> Decision:
        d = self.pipeline.process(
            device_id=t.device_id, ts=t.timestamp, heart_rate=t.heart_rate, spo2=t.spo2,
            zone_name=t.zone_name, lat=t.lat, lon=t.lon, local_aqi=t.local_aqi, scenario=t.scenario,
        )
        self.db.log_reading({"ts": d.ts, "device_id": d.device_id, "zone_name": d.zone_name,
                             "scenario": d.scenario, "hr_raw": d.hr_raw, "spo2_raw": d.spo2_raw,
                             "hr_filtered": d.hr_filtered, "spo2_filtered": d.spo2_filtered,
                             "local_aqi": d.local_aqi})
        reasons = list(d.layer1_reasons)
        if d.layer2 > Level.NORMAL:
            reasons.append(f"Random Forest: {d.layer2.label}")
        decision_id = self.db.log_decision({
            "ts": d.ts, "device_id": d.device_id, "zone_name": d.zone_name,
            "layer1": d.layer1.label, "layer2": d.layer2.label, "final": d.final.label,
            "silent_hypoxia": d.silent_hypoxia, "reasons": reasons, "alert_status": d.alert_status,
        })
        self.nodes[d.device_id] = d.node_view(t.lat, t.lon)
        self.received_at[d.device_id] = time.time()
        self.dirty.add(d.device_id)

        if d.alert_raised:
            await self._raise_alert(d, reasons, decision_id)

        streak = self.crit_streak.get(d.device_id, 0) + 1 if d.final == Level.CRITICAL else 0
        self.crit_streak[d.device_id] = streak
        if streak == DISPATCH_CONFIRM_SAMPLES:
            alert = next((a for a in self.alerts if a["device_id"] == d.device_id
                          and a["level"] == "Critical" and a["mission_id"] is None), None)
            if alert is not None:
                task = asyncio.create_task(self._dispatch(alert))
                self._tasks.add(task)
                task.add_done_callback(self._tasks.discard)
        return d

    async def _raise_alert(self, d: Decision, reasons: list[str], decision_id: int) -> None:
        site = NODE_BY_ID.get(d.device_id)
        alert = {
            "id": f"ALT-{next(self._alert_seq):05d}", "ts": time.time(), "sensor_ts": d.ts,
            "device_id": d.device_id, "zone_name": d.zone_name,
            "locality": site.locality if site else None,
            "level": d.final.label, "reasons": reasons, "silent_hypoxia": d.silent_hypoxia,
            "heart_rate": d.hr_filtered, "spo2": d.spo2_filtered, "local_aqi": d.local_aqi,
            "lat": self.nodes[d.device_id]["lat"], "lon": self.nodes[d.device_id]["lon"],
            "mission_id": None,
        }
        self.alerts.appendleft(alert)
        self._decision_by_alert[alert["id"]] = decision_id
        await self.hub.broadcast({"type": "alert", "alert": alert})
        if d.final == Level.CRITICAL:
            if self.control.email_enabled:
                sent = self.notifier.send_async(
                    f"[CRITICAL] {d.device_id} {d.zone_name}",
                    f"{d.device_id} ({alert['locality']}) SpO2 {d.spo2_filtered:.0f}% "
                    f"HR {d.hr_filtered:.0f} bpm\n" + "\n".join(reasons))
                if sent:
                    self.db.log_event(time.time(), "email_sent", {"alert_id": alert["id"]})

    async def _dispatch(self, alert: dict[str, Any]) -> None:
        try:
            mission = await self.dispatch.request(alert["device_id"], alert["zone_name"],
                                                  alert["lat"], alert["lon"])
        except Exception:
            log.exception("dispatch failed")
            return
        if mission is not None:
            alert["mission_id"] = mission.id
            self.db.set_decision_mission(self._decision_by_alert.get(alert["id"], 0), mission.id)
            await self.hub.broadcast({"type": "alert_update", "alert": alert})

    # ----- periodic loop -----
    async def run(self) -> None:
        last = time.monotonic()
        n = 0
        while True:
            await asyncio.sleep(1.0)
            now = time.monotonic()
            dt, last = now - last, now
            n += 1
            try:
                self.dispatch.tick(dt, self.control.speed)
                if n % 5 == 0:
                    await self.dispatch.retry_pending()
                for ev in self.dispatch.drain():
                    self.db.log_event(ev["ts"], ev["kind"], ev["payload"])
                    await self.hub.broadcast({"type": ev["kind"], **ev})
                self.db.flush()
                await self.broadcast_tick()
            except Exception:
                log.exception("tick failed")

    def kpis(self) -> dict[str, int]:
        counts = {"Critical": 0, "Warning": 0, "Normal": 0}
        for v in self.nodes.values():
            if v.get("status") in counts:
                counts[v["status"]] += 1
        return {"nodes": len(NODES), "zones": len(ZONES), "hospitals": len(HOSPITALS),
                "critical": counts["Critical"], "warning": counts["Warning"], "normal": counts["Normal"]}

    async def broadcast_tick(self) -> None:
        dirty, self.dirty = self.dirty, set()
        nodes = [n for n in self.node_list() if n["device_id"] in dirty or n.get("stale")]
        await self.hub.broadcast({
            "type": "tick", "ts": time.time(), "nodes": nodes, "kpis": self.kpis(),
            **self.dispatch.snapshot(), "events": self.active_events(),
            "control": self.control.model_dump(),
        })

    def snapshot(self) -> dict[str, Any]:
        return {"type": "snapshot", "ts": time.time(), "nodes": self.node_list(),
                "alerts": list(self.alerts)[:50], "kpis": self.kpis(),
                **self.dispatch.snapshot(), "events": self.active_events(),
                "control": self.control.model_dump(),
                "email_available": self.notifier.available}


def create_app(cfg: Settings = settings, db_path: str | None = None, start_loop: bool = True) -> FastAPI:
    rt: Runtime | None = None

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        nonlocal rt
        rt = Runtime(cfg, db_path)
        app.state.rt = rt
        loop_task = asyncio.create_task(rt.run()) if start_loop else None
        yield
        if loop_task:
            loop_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await loop_task
        rt.db.close()

    app = FastAPI(
        title="Chennai Smart City Command System",
        version="0.1.0",
        description="Research prototype. Simulated data only. Not a certified medical device.",
        lifespan=lifespan,
    )
    app.add_middleware(CORSMiddleware, allow_origins=list(cfg.cors_origins),
                       allow_methods=["*"], allow_headers=["*"])

    def R() -> Runtime:
        assert rt is not None, "runtime not started"
        return rt

    api = "/api/v1"

    @app.get(f"{api}/health")
    def health() -> dict[str, Any]:
        r = R()
        return {"ok": True, "uptime_s": round(time.time() - r.started_at),
                "routing_mode": r.router.mode, "clients": len(r.hub.clients)}

    @app.post(f"{api}/telemetry", response_model=TelemetryOut)
    async def telemetry(t: TelemetryIn) -> TelemetryOut:
        if t.zone_name not in ZONE_BY_NAME:
            raise HTTPException(422, f"unknown zone {t.zone_name!r}")
        d = await R().ingest(t)
        return TelemetryOut(device_id=d.device_id, final=d.final.label,
                            alert_status=d.alert_status, silent_hypoxia=d.silent_hypoxia)

    @app.get(f"{api}/zones")
    def zones() -> list[dict[str, Any]]:
        return [{"name": z.name, "code": z.code, "risk": z.risk, "description": z.description,
                 "base_aqi": z.base_aqi} for z in ZONES]

    @app.get(f"{api}/nodes")
    def nodes() -> list[dict[str, Any]]:
        return R().node_list()

    @app.get(f"{api}/nodes/{{device_id}}/history")
    def node_history(device_id: str, seconds: int = Query(180, ge=10, le=300)) -> dict[str, Any]:
        r = R()
        if device_id not in NODE_BY_ID:
            raise HTTPException(404, "unknown device")
        st = r.pipeline.devices.get(device_id)
        samples = list(st.history) if st else []
        if samples:
            t_end = samples[-1]["ts"]
            samples = [s for s in samples if s["ts"] >= t_end - seconds]
        node = next(n for n in r.node_list() if n["device_id"] == device_id)
        return {"device_id": device_id, "node": node, "samples": samples}

    @app.get(f"{api}/alerts")
    def alerts(limit: int = Query(50, ge=1, le=200)) -> list[dict[str, Any]]:
        return list(R().alerts)[:limit]

    @app.get(f"{api}/hospitals")
    def hospitals() -> list[dict[str, Any]]:
        return R().dispatch.snapshot()["hospitals"]

    @app.get(f"{api}/ambulances")
    def ambulances() -> dict[str, Any]:
        s = R().dispatch.snapshot()
        return {"ambulances": s["ambulances"], "missions": s["missions"],
                "routing_mode": s["routing_mode"]}

    @app.post(f"{api}/events/inject")
    async def inject(body: InjectEvent) -> dict[str, Any]:
        r = R()
        preset = EVENT_PRESETS[body.preset]
        now = time.time()
        ev = {"id": f"EVT-{next(r._event_seq):03d}", "preset": body.preset, **preset,
              "started_at": now, "expires_at": now + preset["duration_s"]}
        r.events.append(ev)
        r.db.log_event(now, "event_injected", ev)
        await r.hub.broadcast({"type": "event", "event": ev})
        return ev

    @app.get(f"{api}/events")
    def events() -> list[dict[str, Any]]:
        return R().active_events()

    @app.get(f"{api}/sim/control")
    def get_control() -> dict[str, Any]:
        r = R()
        return {**r.control.model_dump(), "events": r.active_events(),
                "email_available": r.notifier.available}

    @app.patch(f"{api}/sim/control")
    async def patch_control(patch: SimControlPatch) -> dict[str, Any]:
        r = R()
        data = r.control.model_dump()
        data.update({k: v for k, v in patch.model_dump().items() if v is not None})
        if data["email_enabled"] and not r.notifier.available:
            data["email_enabled"] = False  # SMTP not configured in .env
        r.control = SimControl(**data)
        r.throttle.enabled = r.control.throttle_enabled
        r.notifier.enabled = r.control.email_enabled
        r.db.log_event(time.time(), "control_changed", data)
        return {**r.control.model_dump(), "email_available": r.notifier.available}

    @app.get(f"{api}/audit")
    def audit(status: str | None = None, level: str | None = None, device_id: str | None = None,
              page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=200)) -> dict[str, Any]:
        return R().db.query_decisions(status=status, level=level, device_id=device_id,
                                      page=page, page_size=page_size)

    @app.get(f"{api}/verification")
    def verification() -> dict[str, Any]:
        r = R()
        report = None
        if cfg.report_path.exists():
            try:
                report = json.loads(cfg.report_path.read_text())
                report.pop("tests", None)
            except (OSError, json.JSONDecodeError):
                report = None
        return {
            "tests": report,
            "model": r.model.evaluation.to_dict(),
            "disclaimer": "Metrics are measured on simulated sessions only and are not "
                          "evidence of clinical accuracy.",
        }

    @app.websocket("/ws/live")
    async def live(ws: WebSocket) -> None:
        r = R()
        await r.hub.connect(ws)
        try:
            await ws.send_text(json.dumps(r.snapshot(), default=str))
            while True:
                await ws.receive_text()  # keep-alive; client pings are ignored
        except WebSocketDisconnect:
            pass
        finally:
            r.hub.disconnect(ws)

    return app


app = create_app()
