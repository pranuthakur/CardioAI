"""Pydantic request/response schemas for the CardioAI inference service.

The request shape intentionally mirrors the Next.js frontend contract
(semantic sex labels, boolean flags) so the API route can forward validated
payloads without translation. Internal mapping to dataset-native numeric
codes happens in `to_dataset_features`.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class AssessmentRequest(BaseModel):
    """Validated health assessment input.

    Ranges follow the UCI Cleveland dataset documentation with reasonable
    clinical margins. Categorical codes use dataset-native values:
    cp in {1,2,3,4}, slope in {1,2,3}, thal in {3,6,7}, restecg in {0,1,2}.
    """

    model_config = ConfigDict(extra="forbid", strict=True)

    age: int = Field(ge=18, le=100, description="Age in years")
    sex: Literal["male", "female"]
    cp: Literal[1, 2, 3, 4] = Field(description="Chest pain type (dataset codes)")
    trestbps: float = Field(ge=60, le=300, description="Resting BP, mm Hg")
    chol: float = Field(ge=100, le=600, description="Serum cholesterol, mg/dL")
    fbs: bool = Field(description="Fasting blood sugar > 120 mg/dL")
    restecg: Literal[0, 1, 2]
    thalach: int = Field(ge=60, le=220, description="Max heart rate achieved, bpm")
    exang: bool = Field(description="Exercise-induced angina")
    oldpeak: float = Field(ge=0, le=10, description="ST depression, mm")
    slope: Literal[1, 2, 3] = Field(description="ST segment slope (dataset codes)")
    ca: float | None = Field(default=None, ge=0, le=3, description="Major vessels 0-3")
    thal: Literal[3, 6, 7] = Field(description="Thallium stress test result")

    def to_dataset_features(self) -> dict:
        """Map API input to dataset-native numeric feature dict."""
        return {
            "age": self.age,
            "sex": 1 if self.sex == "male" else 0,
            "cp": self.cp,
            "trestbps": self.trestbps,
            "chol": self.chol,
            "fbs": 1 if self.fbs else 0,
            "restecg": self.restecg,
            "thalach": self.thalach,
            "exang": 1 if self.exang else 0,
            "oldpeak": self.oldpeak,
            "slope": self.slope,
            "ca": self.ca,  # None -> NaN -> median imputation in pipeline
            "thal": self.thal,
        }


class PredictionOut(BaseModel):
    predicted_class: int = Field(description="0 = absence, 1 = presence indicator")
    probability: float = Field(ge=0.0, le=1.0, description="P(presence) from the model")
    risk_category: Literal["low", "high"] = Field(
        description="Educational risk band derived from predicted_class at the 0.5 threshold"
    )


class ModelInfo(BaseModel):
    name: str
    version: str
    algorithm: str | None = None


class PredictResponse(BaseModel):
    success: bool
    prediction: PredictionOut
    model: ModelInfo
    disclaimer: str


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    model_loaded: bool
    model_config = ConfigDict(extra="forbid")

