"""SQLite audit trail: every reading, every decision, and system events."""
from __future__ import annotations

import json
import sqlite3
import threading
from pathlib import Path
from typing import Any

SCHEMA = """
CREATE TABLE IF NOT EXISTS readings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts REAL NOT NULL, device_id TEXT NOT NULL, zone_name TEXT NOT NULL, scenario TEXT,
    hr_raw REAL, spo2_raw REAL, hr_filtered REAL, spo2_filtered REAL, local_aqi REAL
);
CREATE TABLE IF NOT EXISTS decisions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts REAL NOT NULL, device_id TEXT NOT NULL, zone_name TEXT NOT NULL,
    layer1 TEXT NOT NULL, layer2 TEXT NOT NULL, final TEXT NOT NULL,
    silent_hypoxia INTEGER NOT NULL, reasons TEXT, alert_status TEXT NOT NULL,
    mission_id TEXT
);
CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts REAL NOT NULL, kind TEXT NOT NULL, payload TEXT
);
CREATE INDEX IF NOT EXISTS ix_dec_ts ON decisions(ts);
CREATE INDEX IF NOT EXISTS ix_dec_status ON decisions(alert_status);
CREATE INDEX IF NOT EXISTS ix_dec_device ON decisions(device_id);
"""


class AuditDB:
    def __init__(self, path: Path | str) -> None:
        self.path = Path(path)
        if str(path) != ":memory:":
            self.path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._conn = sqlite3.connect(str(path), check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._conn.execute("PRAGMA journal_mode=WAL")
        self._conn.execute("PRAGMA synchronous=NORMAL")
        self._conn.executescript(SCHEMA)
        self._pending = 0

    def log_reading(self, r: dict[str, Any]) -> None:
        with self._lock:
            self._conn.execute(
                "INSERT INTO readings (ts, device_id, zone_name, scenario, hr_raw, spo2_raw,"
                " hr_filtered, spo2_filtered, local_aqi) VALUES (?,?,?,?,?,?,?,?,?)",
                (r["ts"], r["device_id"], r["zone_name"], r.get("scenario"), r["hr_raw"],
                 r["spo2_raw"], r["hr_filtered"], r["spo2_filtered"], r.get("local_aqi")),
            )
            self._tick()

    def log_decision(self, d: dict[str, Any]) -> int:
        with self._lock:
            cur = self._conn.execute(
                "INSERT INTO decisions (ts, device_id, zone_name, layer1, layer2, final,"
                " silent_hypoxia, reasons, alert_status, mission_id) VALUES (?,?,?,?,?,?,?,?,?,?)",
                (d["ts"], d["device_id"], d["zone_name"], d["layer1"], d["layer2"], d["final"],
                 int(d["silent_hypoxia"]), json.dumps(d.get("reasons", [])), d["alert_status"],
                 d.get("mission_id")),
            )
            self._tick()
            return int(cur.lastrowid or 0)

    def set_decision_mission(self, decision_id: int, mission_id: str) -> None:
        with self._lock:
            self._conn.execute("UPDATE decisions SET mission_id=? WHERE id=?", (mission_id, decision_id))
            self._tick()

    def log_event(self, ts: float, kind: str, payload: dict[str, Any]) -> None:
        with self._lock:
            self._conn.execute("INSERT INTO events (ts, kind, payload) VALUES (?,?,?)",
                               (ts, kind, json.dumps(payload)))
            self._tick()

    def _tick(self) -> None:
        self._pending += 1
        if self._pending >= 50:
            self._conn.commit()
            self._pending = 0

    def flush(self) -> None:
        with self._lock:
            self._conn.commit()
            self._pending = 0

    def query_decisions(
        self, *, status: str | None = None, level: str | None = None, device_id: str | None = None,
        page: int = 1, page_size: int = 25,
    ) -> dict[str, Any]:
        where, args = [], []
        if status:
            where.append("alert_status = ?"); args.append(status)
        if level:
            where.append("final = ?"); args.append(level)
        if device_id:
            where.append("device_id = ?"); args.append(device_id)
        clause = f"WHERE {' AND '.join(where)}" if where else ""
        page = max(1, page); page_size = max(1, min(page_size, 200))
        with self._lock:
            self._conn.commit(); self._pending = 0
            total = self._conn.execute(f"SELECT COUNT(*) FROM decisions {clause}", args).fetchone()[0]
            rows = self._conn.execute(
                f"SELECT * FROM decisions {clause} ORDER BY id DESC LIMIT ? OFFSET ?",
                [*args, page_size, (page - 1) * page_size],
            ).fetchall()
            counts = dict(self._conn.execute(
                "SELECT alert_status, COUNT(*) FROM decisions GROUP BY alert_status").fetchall())
        items = []
        for r in rows:
            item = dict(r)
            item["reasons"] = json.loads(item["reasons"] or "[]")
            item["silent_hypoxia"] = bool(item["silent_hypoxia"])
            items.append(item)
        return {"items": items, "total": total, "page": page, "page_size": page_size,
                "status_counts": counts}

    def close(self) -> None:
        self.flush()
        self._conn.close()
