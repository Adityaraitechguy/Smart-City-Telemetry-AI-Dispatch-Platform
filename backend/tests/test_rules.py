from engine.levels import Level
from engine.rules import evaluate_rules

TABLE = [
    (75, 97, Level.NORMAL), (110, 97, Level.WARNING), (140, 97, Level.CRITICAL),
    (75, 92, Level.WARNING), (75, 88, Level.CRITICAL), (45, 97, Level.WARNING),
    (35, 97, Level.CRITICAL),
]


def test_threshold_table():
    for hr, spo2, expected in TABLE:
        assert evaluate_rules(hr, spo2).level == expected, (hr, spo2)


def test_silent_hypoxia_flag_is_critical_with_reason():
    v = evaluate_rules(76, 95, silent_hypoxia=True)
    assert v.level == Level.CRITICAL
    assert any("Silent hypoxia" in r for r in v.reasons)
