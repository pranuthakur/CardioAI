"""Loads the CardioAI model artifact and serves predictions.

The inference path reuses `ml/src/predict.py`, so preprocessing, feature
ordering and the fitted pipeline are identical to training time.
"""

from __future__ import annotations

import sys
from pathlib import Path

from .config import ML_SRC_DIR, metadata_path, model_path

_model = None
_metadata = None
_load_error: str | None = None


def _ensure_ml_src_on_path() -> None:
    ml_src = str(ML_SRC_DIR)
    if ml_src not in sys.path:
        sys.path.insert(0, ml_src)


def load() -> None:
    """Load artifact once. Records (but does not raise) load failures so the
    service can report model_loaded=false via /health and 503 on /predict."""
    global _model, _metadata, _load_error
    if _model is not None or _load_error is not None:
        return
    try:
        _ensure_ml_src_on_path()
        import predict as ml_predict  # noqa: PLC0415 - deferred: path set above

        _model = ml_predict.load_model(model_path(), metadata_path())
        _metadata = ml_predict.get_metadata()
    except Exception as exc:  # artifact missing/corrupt -> service degraded
        _load_error = f"{type(exc).__name__}: {exc}"


def is_loaded() -> bool:
    return _model is not None


def load_error() -> str | None:
    return _load_error


def model_info() -> dict:
    meta = _metadata or {}
    return {
        "name": "CardioAI",
        "version": meta.get("version", "1.0.0"),
        "algorithm": meta.get("algorithm"),
    }


def predict(features: dict) -> dict:
    """Return {predicted_class, probability} using the real pipeline."""
    if _model is None:
        raise RuntimeError(_load_error or "Model not loaded")
    _ensure_ml_src_on_path()
    import predict as ml_predict  # noqa: PLC0415

    return ml_predict.predict(features)
