"""CardioAI inference service configuration.

Paths resolve relative to this file so the service works whether launched
from the repo root, ml_service/, or a container WORKDIR.
"""

from __future__ import annotations

import os
from pathlib import Path

# ml_service/app/config.py -> parents[2] == repo root
REPO_ROOT = Path(__file__).resolve().parents[2]
ML_SRC_DIR = REPO_ROOT / "ml" / "src"

SERVICE_NAME = "cardioai-ml-service"
SERVICE_VERSION = "1.0.0"

DEFAULT_MODEL_PATH = REPO_ROOT / "ml" / "artifacts" / "cardioai_model.joblib"
DEFAULT_METADATA_PATH = REPO_ROOT / "ml" / "artifacts" / "cardioai_model_metadata.json"


def model_path() -> Path:
    return Path(os.environ.get("CARDIOAI_MODEL_PATH", DEFAULT_MODEL_PATH))


def metadata_path() -> Path:
    return Path(os.environ.get("CARDIOAI_MODEL_METADATA_PATH", DEFAULT_METADATA_PATH))
