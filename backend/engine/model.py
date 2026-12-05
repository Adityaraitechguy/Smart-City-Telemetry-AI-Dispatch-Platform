"""Layer 2: Random Forest risk classifier over 60 s windows.

The model is trained on simulated sessions only. Metrics produced here describe
performance on held-out *simulated* sessions and say nothing about real patients.
"""
from __future__ import annotations

import logging
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Sequence

import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import confusion_matrix, recall_score

from engine.dataset import Window, build_dataset
from engine.features import FEATURE_NAMES, MIN_SAMPLES, extract_features
from engine.levels import Level
from engine.partition import leakage, split_by_session

log = logging.getLogger(__name__)
MODEL_VERSION = "rf-v3"


@dataclass
class Evaluation:
    model_version: str
    evaluated_on: str
    n_train_sessions: int
    n_test_sessions: int
    n_train_windows: int
    n_test_windows: int
    session_leakage: int
    critical_recall: float
    warning_recall: float
    normal_recall: float
    confusion_matrix: list[list[int]]
    labels: list[str]

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass(frozen=True)
class ModelVerdict:
    level: Level
    probabilities: dict[str, float] | None
    note: str


class RiskModel:
    def __init__(self, clf: RandomForestClassifier, evaluation: Evaluation) -> None:
        self.clf = clf
        self.evaluation = evaluation

    # ---------- training ----------
    @staticmethod
    def make_classifier(seed: int = 42) -> RandomForestClassifier:
        return RandomForestClassifier(
            n_estimators=60, max_depth=8, min_samples_leaf=2,
            class_weight="balanced", random_state=seed, n_jobs=1,
        )

    @classmethod
    def train(cls, windows: Sequence[Window] | None = None, seed: int = 42) -> "RiskModel":
        windows = list(windows) if windows is not None else build_dataset()
        train_ids, test_ids = split_by_session(
            [w.session_id for w in windows], [w.scenario for w in windows], 0.3, seed
        )
        tr = [w for w in windows if w.session_id in train_ids]
        te = [w for w in windows if w.session_id in test_ids]
        X_tr = np.stack([w.features for w in tr]); y_tr = np.array([w.label for w in tr])
        X_te = np.stack([w.features for w in te]); y_te = np.array([w.label for w in te])

        clf = cls.make_classifier(seed).fit(X_tr, y_tr)
        y_hat = clf.predict(X_te)
        labels = [int(l) for l in Level]
        rec = recall_score(y_te, y_hat, labels=labels, average=None, zero_division=0)
        ev = Evaluation(
            model_version=MODEL_VERSION,
            evaluated_on="held-out simulated sessions (session-level split)",
            n_train_sessions=len(train_ids), n_test_sessions=len(test_ids),
            n_train_windows=len(tr), n_test_windows=len(te),
            session_leakage=leakage(train_ids, test_ids),
            normal_recall=round(float(rec[0]), 4),
            warning_recall=round(float(rec[1]), 4),
            critical_recall=round(float(rec[2]), 4),
            confusion_matrix=confusion_matrix(y_te, y_hat, labels=labels).tolist(),
            labels=[l.label for l in Level],
        )
        return cls(clf, ev)

    # ---------- persistence ----------
    def save(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        joblib.dump({"version": MODEL_VERSION, "clf": self.clf, "evaluation": self.evaluation}, path)

    @classmethod
    def load_or_train(cls, path: Path) -> "RiskModel":
        if path.exists():
            try:
                blob = joblib.load(path)
                if blob.get("version") == MODEL_VERSION:
                    return cls(blob["clf"], blob["evaluation"])
            except Exception as exc:  # corrupted or incompatible artifact
                log.warning("Could not load model artifact (%s); retraining", exc)
        model = cls.train()
        model.save(path)
        return model

    # ---------- inference ----------
    def predict(self, samples: Sequence[tuple[float, float, float]]) -> ModelVerdict:
        if len(samples) < MIN_SAMPLES:
            return ModelVerdict(Level.NORMAL, None, f"warming up ({len(samples)}/{MIN_SAMPLES} samples)")
        x = extract_features(samples).reshape(1, -1)
        proba = self.clf.predict_proba(x)[0]
        classes = [int(c) for c in self.clf.classes_]
        best = Level(classes[int(np.argmax(proba))])
        probs = {Level(c).label: round(float(p), 3) for c, p in zip(classes, proba)}
        return ModelVerdict(best, probs, "60 s window")


__all__ = ["RiskModel", "ModelVerdict", "Evaluation", "FEATURE_NAMES"]
