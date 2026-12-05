import numpy as np

from engine.dataset import simulate_session
from engine.levels import Level


def test_critical_recall_on_held_out_sessions(trained_model):
    ev = trained_model.evaluation
    assert ev.session_leakage == 0
    assert ev.n_test_sessions > 0
    # Measured on held-out *simulated* sessions only.
    assert ev.critical_recall >= 0.95


def test_predicts_silent_hypoxia_window_and_warms_up(trained_model):
    rng = np.random.default_rng(123)
    window = simulate_session("silent_hypoxia", 60, rng)
    assert trained_model.predict(window).level == Level.CRITICAL
    assert trained_model.predict(window[:5]).probabilities is None  # not enough samples
