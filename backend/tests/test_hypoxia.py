from engine.hypoxia import check_silent_hypoxia


def _series(spo2_start, spo2_end, hr_amp, seconds=60):
    out = []
    for t in range(seconds + 1):
        spo2 = spo2_start + (spo2_end - spo2_start) * t / seconds
        hr = 75 + (hr_amp if t % 2 else -hr_amp) / 2
        out.append((float(t), hr, spo2))
    return out


def test_flags_drop_with_flat_heart_rate():
    r = check_silent_hypoxia(_series(97, 93.5, hr_amp=4))
    assert r.flag and r.spo2_drop >= 3


def test_no_flag_when_heart_rate_compensates():
    r = check_silent_hypoxia(_series(97, 93, hr_amp=14))
    assert not r.flag and r.hr_variation >= 10


def test_no_flag_for_small_drop_or_short_history():
    assert not check_silent_hypoxia(_series(97, 95, hr_amp=2)).flag
    assert not check_silent_hypoxia(_series(97, 90, hr_amp=2, seconds=20)).flag
