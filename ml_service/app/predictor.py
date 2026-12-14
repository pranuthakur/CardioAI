"""Loads the CardioAI model artifact and serves predictions.

The inference path reuses `ml/src/predict.py`, so preprocessing, feature
ordering and the fitted pipeline are identical to training time.
"""

from __future__ import annotations

import logging
import platform
import re
import sys
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path

from .config import ML_SRC_DIR, metadata_path, model_path

_model = None
_metadata = None
_load_error: str | None = None
_logger = logging.getLogger(__name__)


def _installed_version(package: str) -> str:
    try:
        return version(package)
    except PackageNotFoundError:
        return "not-installed"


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
    stage = "pipeline_import"
    try:
        _ensure_ml_src_on_path()
        import predict as ml_predict  # noqa: PLC0415 - deferred: path set above

        stage = "artifact_deserialization"
        loaded_model = ml_predict.load_model(model_path(), metadata_path())
        loaded_metadata = ml_predict.get_metadata()
        _model = loaded_model
        _metadata = loaded_metadata
        _logger.info(
            "Trained model loaded successfully (python=%s, scikit_learn=%s, joblib=%s).",
            platform.python_version(),
            _installed_version("scikit-learn"),
            _installed_version("joblib"),
        )
    except ModuleNotFoundError as exc:
        module = (
            exc.name
            if isinstance(exc.name, str)
            and re.fullmatch(r"[A-Za-z_][A-Za-z0-9_.]*", exc.name)
            else "unknown"
        )
        _load_error = "Model loading failed (ModuleNotFoundError)."
        _logger.error(
            "Model loading failed at %s: required module %s is unavailable (python=%s, scikit_learn=%s, joblib=%s).",
            stage,
            module,
            platform.python_version(),
            _installed_version("scikit-learn"),
            _installed_version("joblib"),
        )
    except FileNotFoundError:
        _load_error = "Model loading failed (FileNotFoundError)."
        _logger.error(
            "Model loading failed at %s: required artifact missing (model_present=%s, metadata_present=%s).",
            stage,
            model_path().is_file(),
            metadata_path().is_file(),
        )
    except Exception as exc:  # artifact missing/corrupt -> service degraded
        error_type = type(exc).__name__
        if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", error_type):
            error_type = "Exception"
        _load_error = f"Model loading failed ({error_type})."
        _logger.error(
            "Model loading failed at %s (%s; python=%s, scikit_learn=%s, joblib=%s). Error details omitted.",
            stage,
            error_type,
            platform.python_version(),
            _installed_version("scikit-learn"),
            _installed_version("joblib"),
        )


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
