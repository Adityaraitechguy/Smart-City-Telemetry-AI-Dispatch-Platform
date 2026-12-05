from engine.levels import Level
from engine.throttle import NO_ALERT, RAISED, THROTTLED, AlertThrottle


def test_second_alert_within_window_is_suppressed():
    t = AlertThrottle(120)
    assert t.check("A", Level.CRITICAL, 0) == RAISED
    assert t.check("A", Level.CRITICAL, 60) == THROTTLED
    assert t.check("B", Level.CRITICAL, 60) == RAISED  # per-device


def test_alert_allowed_after_window_and_normal_never_alerts():
    t = AlertThrottle(120)
    assert t.check("A", Level.WARNING, 0) == RAISED
    assert t.check("A", Level.WARNING, 120) == RAISED
    assert t.check("A", Level.NORMAL, 121) == NO_ALERT


def test_escalation_bypasses_throttle_and_disable_switch():
    t = AlertThrottle(120)
    assert t.check("A", Level.WARNING, 0) == RAISED
    assert t.check("A", Level.CRITICAL, 10) == RAISED
    assert t.check("A", Level.WARNING, 20) == THROTTLED
    t.enabled = False
    assert t.check("A", Level.CRITICAL, 30) == RAISED
