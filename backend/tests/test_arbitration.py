from engine.arbitration import arbitrate
from engine.levels import Level


def test_most_severe_verdict_wins():
    assert arbitrate(Level.NORMAL, Level.CRITICAL) == Level.CRITICAL
    assert arbitrate(Level.WARNING, Level.NORMAL) == Level.WARNING
    assert arbitrate(Level.CRITICAL, Level.WARNING) == Level.CRITICAL


def test_ordering_and_empty_default():
    assert Level.NORMAL < Level.WARNING < Level.CRITICAL
    assert arbitrate() == Level.NORMAL
    assert arbitrate(Level.NORMAL, Level.NORMAL) == Level.NORMAL
