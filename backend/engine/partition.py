"""Session-level train/test partitioning (prevents window leakage)."""
from __future__ import annotations

from collections import defaultdict
from typing import Sequence

import numpy as np


def split_by_session(
    session_ids: Sequence[str],
    strata: Sequence[str],
    test_fraction: float = 0.3,
    seed: int = 42,
) -> tuple[set[str], set[str]]:
    """Return (train_sessions, test_sessions). Stratified so every stratum appears in both."""
    by_stratum: dict[str, set[str]] = defaultdict(set)
    for sid, stratum in zip(session_ids, strata):
        by_stratum[stratum].add(sid)
    rng = np.random.default_rng(seed)
    train, test = set(), set()
    for stratum in sorted(by_stratum):
        ids = sorted(by_stratum[stratum])
        rng.shuffle(ids)
        n_test = max(1, int(round(len(ids) * test_fraction))) if len(ids) > 1 else 0
        test.update(ids[:n_test])
        train.update(ids[n_test:])
    return train, test


def leakage(train: set[str], test: set[str]) -> int:
    return len(train & test)
