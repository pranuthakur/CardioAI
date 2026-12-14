# CardioAI ML pipeline configuration.
# All paths are resolved relative to the repository root.

from __future__ import annotations

from pathlib import Path

# ml/src/config.py -> parents[2] == ml/ -> parents[3] == repo root
ML_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_DIR.parent

RAW_DATA_PATH = ML_DIR / "data" / "raw" / "processed.cleveland.data"
RAW_DOCS_PATH = ML_DIR / "data" / "raw" / "heart-disease.names"
PROCESSED_DIR = ML_DIR / "data" / "processed"
ARTIFACTS_DIR = ML_DIR / "artifacts"
REPORTS_DIR = ML_DIR / "reports"
FIGURES_DIR = REPORTS_DIR / "figures"
METRICS_DIR = REPORTS_DIR / "metrics"

MODEL_ARTIFACT_PATH = ARTIFACTS_DIR / "cardioai_model.joblib"
MODEL_METADATA_PATH = ARTIFACTS_DIR / "cardioai_model_metadata.json"

# Reproducibility
RANDOM_STATE = 42
TEST_SIZE = 0.2
CV_FOLDS = 5

# Dataset facts (verified against heart-disease.names, UCI dataset id 45)
DATASET_NAME = "Heart Disease (UCI ML Repository, id 45)"
DATASET_SUBSET = "processed.cleveland.data"
DATASET_SOURCE_URL = (
    "https://archive.ics.uci.edu/dataset/45/heart+disease"
    "?file=684972938fd328744d005fb4"
)
DATASET_LICENSE = "CC BY 4.0"
DATASET_CITATION = (
    "Detrano, R., Jánosi, A., Steinbrunn, W., Pfisterer, M., Schmid, J., "
    "Sandhu, S., Guppy, K., Lee, S., & Froelicher, V. (1989). International "
    "application of a new probability algorithm for the diagnosis of coronary "
    "artery disease. American Journal of Cardiology, 64, 304-310."
)

# Feature names in the order they appear in the raw file (excluding `num`).
FEATURE_COLUMNS = [
    "age",
    "sex",
    "cp",
    "trestbps",
    "chol",
    "fbs",
    "restecg",
    "thalach",
    "exang",
    "oldpeak",
    "slope",
    "ca",
    "thal",
]
TARGET_COLUMN = "num"

# Columns treated as categorical codes (one-hot encoded inside the pipeline).
CATEGORICAL_FEATURES = ["sex", "cp", "fbs", "restecg", "exang", "slope", "thal"]
# Columns treated as continuous measurements (median-imputed, standardized).
NUMERIC_FEATURES = ["age", "trestbps", "chol", "thalach", "oldpeak", "ca"]

# Dataset-native code documentation (from heart-disease.names).
CODE_DOCUMENTATION = {
    "sex": {"0": "female", "1": "male"},
    "cp": {
        "1": "typical angina",
        "2": "atypical angina",
        "3": "non-anginal pain",
        "4": "asymptomatic",
    },
    "fbs": {"0": "false", "1": "true (>120 mg/dl)"},
    "restecg": {
        "0": "normal",
        "1": "ST-T wave abnormality",
        "2": "probable/definite LVH (Estes' criteria)",
    },
    "exang": {"0": "no", "1": "yes"},
    "slope": {"1": "upsloping", "2": "flat", "3": "downsloping"},
    "thal": {"3": "normal", "6": "fixed defect", "7": "reversible defect"},
}

# Target mapping: angiographic disease status `num` (0 = <50% narrowing).
# Binary convention used throughout CardioAI: 0 = absence, 1 = presence
# (any of num in {1,2,3,4}).
TARGET_POSITIVE_VALUES = [1, 2, 3, 4]
TARGET_NEGATIVE_VALUE = 0
TARGET_NAMES = ["absence", "presence"]
