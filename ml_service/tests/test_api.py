"""API tests for the CardioAI ML service using FastAPI TestClient."""

import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "ml_service"))

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

VALID_PAYLOAD = {
    "age": 63,
    "sex": "male",
    "cp": 1,
    "trestbps": 145,
    "chol": 233,
    "fbs": True,
    "restecg": 2,
    "thalach": 150,
    "exang": False,
    "oldpeak": 2.3,
    "slope": 3,
    "ca": 0,
    "thal": 6,
}
AUTH_HEADERS = {"Authorization": "Bearer test-inference-key"}


@pytest.fixture(autouse=True)
def configured_service_key(monkeypatch):
    monkeypatch.setenv("ML_SERVICE_API_KEY", "test-inference-key")


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_health(client):
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["model_loaded"] is True
    assert res.headers["cache-control"] == "no-store"
    assert res.headers["x-content-type-options"] == "nosniff"


def test_health_returns_503_when_model_is_unavailable(client, monkeypatch):
    from app import predictor

    monkeypatch.setattr(predictor, "is_loaded", lambda: False)
    res = client.get("/health")
    assert res.status_code == 503
    assert res.json() == {
        "status": "degraded",
        "service": "cardioai-ml-service",
        "version": "1.0.0",
        "model_loaded": False,
    }


def test_model_load_logging_omits_exception_details(monkeypatch, caplog):
    import builtins
    import logging

    from app import predictor

    previous = (predictor._model, predictor._metadata, predictor._load_error)
    original_import = builtins.__import__

    def fail_pipeline_import(name, *args, **kwargs):
        if name == "predict":
            raise RuntimeError("private-path-and-secret-sentinel")
        return original_import(name, *args, **kwargs)

    monkeypatch.setattr(predictor, "_model", None)
    monkeypatch.setattr(predictor, "_metadata", None)
    monkeypatch.setattr(predictor, "_load_error", None)
    monkeypatch.setattr(predictor, "_ensure_ml_src_on_path", lambda: None)
    monkeypatch.setattr(builtins, "__import__", fail_pipeline_import)
    try:
        with caplog.at_level(logging.ERROR, logger="app.predictor"):
            predictor.load()
        assert "RuntimeError" in caplog.text
        assert "private-path-and-secret-sentinel" not in caplog.text
    finally:
        predictor._model, predictor._metadata, predictor._load_error = previous


def test_predict_valid(client):
    res = client.post("/predict", json=VALID_PAYLOAD, headers=AUTH_HEADERS)
    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert body["prediction"]["predicted_class"] in (0, 1)
    assert 0.0 <= body["prediction"]["probability"] <= 1.0
    assert body["prediction"]["risk_category"] in ("low", "high")
    assert body["model"]["name"] == "CardioAI"
    assert "disclaimer" in body


def test_predict_missing_fields(client):
    res = client.post("/predict", json={"age": 50}, headers=AUTH_HEADERS)
    assert res.status_code == 422


def test_predict_out_of_range(client):
    bad = {**VALID_PAYLOAD, "age": 200, "cp": 9, "thal": 5}
    res = client.post("/predict", json=bad, headers=AUTH_HEADERS)
    assert res.status_code == 422


def test_predict_rejects_unexpected_fields(client):
    assert client.post("/predict", json={**VALID_PAYLOAD, "secret": "x"}, headers=AUTH_HEADERS).status_code == 422


def test_request_size_limit(client):
    res = client.post("/predict", content=b" " * (16 * 1024 + 1), headers={**AUTH_HEADERS, "Content-Type": "application/json"})
    assert res.status_code == 413


def test_prediction_errors_are_sanitized(client, monkeypatch):
    from app import predictor
    monkeypatch.setattr(predictor, "predict", lambda _: (_ for _ in ()).throw(RuntimeError("private-path-and-input")))
    res = client.post("/predict", json=VALID_PAYLOAD, headers=AUTH_HEADERS)
    assert res.status_code == 500
    assert "private-path-and-input" not in res.text


def test_model_load_error_is_not_exposed(client, monkeypatch):
    from app import predictor
    monkeypatch.setattr(predictor, "is_loaded", lambda: False)
    monkeypatch.setattr(predictor, "load_error", lambda: "FileNotFoundError: C:\\private\\model.joblib")
    res = client.post("/predict", json=VALID_PAYLOAD, headers=AUTH_HEADERS)
    assert res.status_code == 503
    assert "private" not in res.text
    assert "model.joblib" not in res.text


def test_predict_wrong_types(client):
    bad = {**VALID_PAYLOAD, "sex": "unknown", "fbs": "yes"}
    res = client.post("/predict", json=bad, headers=AUTH_HEADERS)
    assert res.status_code == 422


def test_predict_rejects_coercible_string_measurement(client):
    assert client.post("/predict", json={**VALID_PAYLOAD, "trestbps": "145"}, headers=AUTH_HEADERS).status_code == 422


def test_predict_invalid_json(client):
    res = client.post(
        "/predict",
        content=b"not-json",
        headers={"Content-Type": "application/json", **AUTH_HEADERS},
    )
    assert res.status_code == 422


def test_predict_consistency_with_pipeline(client):
    """Service output must equal direct pipeline output for same features."""
    import sys as _sys
    from pathlib import Path as _P

    ml_src = str(_P(__file__).resolve().parents[2] / "ml" / "src")
    if ml_src not in _sys.path:
        _sys.path.insert(0, ml_src)
    import predict as ml_predict  # noqa: PLC0415

    direct = ml_predict.predict(
        {
            "age": VALID_PAYLOAD["age"],
            "sex": 1,
            "cp": VALID_PAYLOAD["cp"],
            "trestbps": VALID_PAYLOAD["trestbps"],
            "chol": VALID_PAYLOAD["chol"],
            "fbs": 1,
            "restecg": VALID_PAYLOAD["restecg"],
            "thalach": VALID_PAYLOAD["thalach"],
            "exang": 0,
            "oldpeak": VALID_PAYLOAD["oldpeak"],
            "slope": VALID_PAYLOAD["slope"],
            "ca": VALID_PAYLOAD["ca"],
            "thal": VALID_PAYLOAD["thal"],
        }
    )
    res = client.post("/predict", json=VALID_PAYLOAD, headers=AUTH_HEADERS).json()
    assert res["prediction"]["predicted_class"] == direct["predicted_class"]
    assert abs(res["prediction"]["probability"] - direct["probability"]) < 1e-9


def test_predict_rejects_missing_service_authorization(client):
    res = client.post("/predict", json=VALID_PAYLOAD)
    assert res.status_code == 401
    assert res.json()["detail"]["error"] == "unauthorized"


def test_predict_rejects_invalid_service_authorization(client):
    res = client.post(
        "/predict",
        json=VALID_PAYLOAD,
        headers={"Authorization": "Bearer wrong-key"},
    )
    assert res.status_code == 401


def test_predict_fails_closed_without_configured_service_key(client, monkeypatch):
    monkeypatch.delenv("ML_SERVICE_API_KEY")
    res = client.post("/predict", json=VALID_PAYLOAD, headers=AUTH_HEADERS)
    assert res.status_code == 503
    assert res.json()["detail"]["error"] == "service_auth_not_configured"
