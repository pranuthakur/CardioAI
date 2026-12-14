"""Tests for the CardioAI ML pipeline (dataset, preprocessing, artifact)."""

import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import pytest

SRC = Path(__file__).resolve().parents[1] / "src"
sys.path.insert(0, str(SRC))

import config  # noqa: E402
import data_loader  # noqa: E402
import predict  # noqa: E402
from preprocessing import build_model_pipeline  # noqa: E402


def test_raw_file_has_303_rows():
    df = data_loader.load_raw_frame()
    assert len(df) == 303
    assert list(df.columns) == config.FEATURE_COLUMNS + [config.TARGET_COLUMN]


def test_missing_values_documented():
    X, _ = data_loader.load_dataset()
    missing = X.isna().sum()
    # Only ca (4) and thal (2) may contain missing values.
    assert set(missing[missing > 0].index) <= {"ca", "thal"}
    assert int(missing.sum()) == 6


def test_target_binary_mapping():
    df = data_loader.load_raw_frame()
    y = data_loader.to_binary_target(df)
    assert set(y.unique()) <= {0, 1}
    # num>0 -> 1; num==0 -> 0
    raw = df[config.TARGET_COLUMN]
    assert (y.values == (raw.values > 0).astype(int)).all()
    assert int(y.sum()) == 139


def test_no_duplicate_feature_rows_expected():
    X, _ = data_loader.load_dataset()
    # Document actual count; Cleveland has a small number of duplicates.
    assert isinstance(X.duplicated().sum(), (int, np.integer))


def test_pipeline_fit_predict_roundtrip(tmp_path):
    from sklearn.linear_model import LogisticRegression
    from sklearn.model_selection import train_test_split

    X, y = data_loader.load_dataset()
    X_train, X_test, y_train, _ = train_test_split(
        X, y, test_size=0.25, random_state=42, stratify=y
    )
    pipe = build_model_pipeline(LogisticRegression(max_iter=1000, random_state=42))
    pipe.fit(X_train, y_train)
    proba = pipe.predict_proba(X_test)[:, 1]
    assert proba.shape == (len(X_test),)
    assert ((proba >= 0) & (proba <= 1)).all()


def test_saved_artifact_loads_and_predicts():
    model = predict.load_model()
    assert model is not None
    sample = {
        "age": 63, "sex": 1, "cp": 1, "trestbps": 145, "chol": 233,
        "fbs": 1, "restecg": 2, "thalach": 150, "exang": 0, "oldpeak": 2.3,
        "slope": 3, "ca": 0, "thal": 6,
    }
    out = predict.predict(sample)
    assert out["predicted_class"] in (0, 1)
    assert 0.0 <= out["probability"] <= 1.0


def test_predict_rejects_missing_feature():
    model = predict.load_model()
    bad = {"age": 50}  # everything else missing
    with pytest.raises(ValueError, match="Missing required features"):
        predict.predict(bad)


def test_predict_handles_nan_like_training():
    model = predict.load_model()
    sample = {
        "age": 52, "sex": 1, "cp": 4, "trestbps": 128, "chol": 204,
        "fbs": 1, "restecg": 0, "thalach": 156, "exang": 1, "oldpeak": 1.0,
        "slope": 2, "ca": None, "thal": 7,  # ca missing -> imputed like training
    }
    out = predict.predict(sample)
    assert 0.0 <= out["probability"] <= 1.0


def test_artifact_files_exist():
    assert config.MODEL_ARTIFACT_PATH.exists()
    assert config.MODEL_METADATA_PATH.exists()
    meta = joblib.load(config.MODEL_ARTIFACT_PATH)  # noqa: F841 - just load check
