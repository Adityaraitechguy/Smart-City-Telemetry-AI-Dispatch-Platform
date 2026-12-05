from engine.filters import RollingMedian, median_filter


def test_median_removes_isolated_spike():
    assert median_filter([72, 72, 140, 73, 72]) == [72, 72, 72, 73, 73]


def test_median_window_is_three_samples():
    f = RollingMedian(3)
    out = [f.update(v) for v in [97, 85, 97, 97, 60, 60]]
    # A single dip is rejected; two consecutive low samples pass (true change).
    assert out == [97, 91, 97, 97, 97, 60]


def test_median_passes_steady_trend():
    trend = [98.0 - 0.2 * i for i in range(10)]
    filtered = median_filter(trend)
    assert filtered[2:] == trend[1:-1]  # one-sample lag, shape preserved
