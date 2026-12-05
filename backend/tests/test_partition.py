from engine.dataset import build_dataset
from engine.partition import leakage, split_by_session


def test_no_session_in_both_splits():
    windows = build_dataset(sessions_per_scenario=6, seconds=90)
    train, test = split_by_session([w.session_id for w in windows], [w.scenario for w in windows])
    assert leakage(train, test) == 0
    assert train and test
    # Every window of a session lands on one side only.
    for w in windows:
        assert (w.session_id in train) != (w.session_id in test)


def test_split_is_stratified_and_deterministic():
    ids = [f"{s}-{i}" for s in ("a", "b", "c") for i in range(10)]
    strata = [i.split("-")[0] for i in ids]
    train1, test1 = split_by_session(ids, strata, 0.3, seed=1)
    train2, test2 = split_by_session(ids, strata, 0.3, seed=1)
    assert (train1, test1) == (train2, test2)
    assert {t.split("-")[0] for t in test1} == {"a", "b", "c"}
