"""Inference helpers: load the trained pipeline and produce predictions.

The service and any batch tooling must go through `predict_proba` /
`predict` on the loaded pipeline so preprocessing and feature ordering are
identical to training time.
"""

from __future__ import annotations

from pathlib import Path

import joblib
import pandas as pd

from config import FEATURE_COLUMNS, MODEL_ARTIFACT_PATH, MODEL_METADATA_PATH

_model = None
_metadata = None


def load_model(artifact_path=None, metadata_path=None):
    """Load the fitted pipeline + metadata once (idempotent)."""
    global _model, _metadata
    if _model is None:
        artifact_path = Path(artifact_path or MODEL_ARTIFACT_PATH)
        metadata_path = Path(metadata_path or MODEL_METADATA_PATH)
        if not artifact_path.exists():
            raise FileNotFoundError(
                f"Model artifact not found: {artifact_path}. "
                "Run `python -m src.train` inside ml/ first."
            )
        _model = joblib.load(artifact_path)
        if metadata_path.exists():
            import json

            _metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
    return _model


def get_metadata():
    load_model()
    return _metadata


def features_to_frame(features: dict) -> pd.DataFrame:
    """Convert a validated feature dict into a one-row DataFrame with the
    exact column order used at training time."""
    missing = [c for c in FEATURE_COLUMNS if c not in features]
    if missing:
        raise ValueError(f"Missing required features: {missing}")
    return pd.DataFrame([{c: features[c] for c in FEATURE_COLUMNS}])


def predict(features: dict) -> dict:
    """Return probability of the positive class (disease presence)."""
    model = load_model()
    frame = features_to_frame(features)
    proba = float(model.predict_proba(frame)[:, 1][0])
    pred = int(model.predict(frame)[0])
    return {"predicted_class": pred, "probability": proba}
