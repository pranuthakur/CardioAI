"""CardioAI ML inference service (FastAPI).

Endpoints:
  GET  /health  - liveness + model status
  POST /predict - validated assessment -> model probability

Run locally:
  uvicorn app.main:app --reload --port 8000   (from ml_service/)
"""

from __future__ import annotations

import os
import secrets
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response
from fastapi.responses import JSONResponse

from . import predictor
from .config import SERVICE_NAME, SERVICE_VERSION
from .schemas import (
    AssessmentRequest,
    HealthResponse,
    ModelInfo,
    PredictResponse,
    PredictionOut,
)

DISCLAIMER = (
    "Educational purposes only. This output is a machine-learning estimate "
    "and is not a medical diagnosis, screening service, or substitute for "
    "professional advice."
)


def require_service_key(authorization: str | None = Header(default=None)) -> None:
    expected = os.environ.get("ML_SERVICE_API_KEY")
    if not expected:
        raise HTTPException(
            status_code=503,
            detail={"error": "service_auth_not_configured", "message": "Service authentication is unavailable."},
        )

    scheme, separator, token = (authorization or "").partition(" ")
    if not separator or scheme.lower() != "bearer" or not secrets.compare_digest(token, expected):
        raise HTTPException(
            status_code=401,
            detail={"error": "unauthorized", "message": "Valid service authorization is required."},
        )

@asynccontextmanager
async def lifespan(_: FastAPI):
    predictor.load()
    yield


app = FastAPI(
    title="CardioAI ML Service",
    version=SERVICE_VERSION,
    description="Heart disease risk prediction inference service (educational).",
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)

MAX_REQUEST_BYTES = 16 * 1024


@app.middleware("http")
async def security_middleware(request: Request, call_next):
    length = request.headers.get("content-length")
    if length and length.isdigit() and int(length) > MAX_REQUEST_BYTES:
        response = JSONResponse({"detail": {"error": "request_too_large", "message": "Request body exceeds the allowed size."}}, status_code=413)
    else:
        response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


@app.get("/health", response_model=HealthResponse)
def health(response: Response) -> HealthResponse:
    model_loaded = predictor.is_loaded()
    response.status_code = 200 if model_loaded else 503
    return HealthResponse(
        status="ok" if model_loaded else "degraded",
        service=SERVICE_NAME,
        version=SERVICE_VERSION,
        model_loaded=model_loaded,
    )


@app.post(
    "/predict",
    response_model=PredictResponse,
    dependencies=[Depends(require_service_key)],
)
def predict(request: AssessmentRequest) -> PredictResponse:
    if not predictor.is_loaded():
        raise HTTPException(
            status_code=503,
            detail={
                "error": "model_unavailable",
                "message": "The prediction model is temporarily unavailable.",
            },
        )
    try:
        result = predictor.predict(request.to_dataset_features())
    except Exception:
        raise HTTPException(
            status_code=500,
            detail={"error": "prediction_failed", "message": "Prediction could not be completed."},
        ) from None

    probability = float(result["probability"])
    predicted_class = int(result["predicted_class"])
    return PredictResponse(
        success=True,
        prediction=PredictionOut(
            predicted_class=predicted_class,
            probability=probability,
            risk_category="high" if predicted_class == 1 else "low",
        ),
        model=ModelInfo(**predictor.model_info()),
        disclaimer=DISCLAIMER,
    )
