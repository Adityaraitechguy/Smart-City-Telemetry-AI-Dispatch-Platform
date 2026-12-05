"""Shared fixtures + a reporter that writes reports/test_report.json for the Verification view."""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

CATEGORIES = {
    "test_filtering": "Signal filtering",
    "test_hypoxia": "Silent hypoxia rule",
    "test_throttle": "Alert throttling",
    "test_rules": "Clinical rules (Layer 1)",
    "test_model": "Random Forest (Layer 2)",
    "test_arbitration": "Arbitration",
    "test_partition": "Session partitioning",
}
_results: list[dict] = []
_metrics: dict = {}


@pytest.fixture(scope="session")
def trained_model():
    from engine.model import RiskModel
    model = RiskModel.train()
    _metrics.update(model.evaluation.to_dict())
    return model


def pytest_runtest_logreport(report):
    if report.when == "call" or (report.when == "setup" and report.outcome != "passed"):
        module = Path(report.location[0]).stem
        _results.append({"nodeid": report.nodeid, "module": module, "outcome": report.outcome,
                         "category": CATEGORIES.get(module, module)})


def pytest_sessionfinish(session, exitstatus):
    if not _results:
        return
    cats: dict[str, dict] = {}
    for r in _results:
        c = cats.setdefault(r["category"], {"name": r["category"], "passed": 0, "total": 0})
        c["total"] += 1
        c["passed"] += r["outcome"] == "passed"
    report = {
        "generated_at": time.time(),
        "passed": sum(r["outcome"] == "passed" for r in _results),
        "total": len(_results),
        "categories": list(cats.values()),
        "tests": _results,
        "model_metrics": _metrics or None,
    }
    out = BACKEND / "reports" / "test_report.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(report, indent=2))
    if _metrics:
        tr = session.config.pluginmanager.get_plugin("terminalreporter")
        if tr:
            tr.write_line(
                f"Layer 2 critical recall on held-out simulated sessions: "
                f"{_metrics['critical_recall']:.3f} "
                f"({_metrics['n_test_sessions']} test sessions, leakage={_metrics['session_leakage']})"
            )
