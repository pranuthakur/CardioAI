"""Preprocessing pipeline for the CardioAI model.

Design rules (no data leakage):
- All imputation/scaling/encoding statistics are estimated inside a single
  sklearn Pipeline fitted on the training split only.
- Categorical code columns are one-hot encoded; continuous columns are
  median-imputed and standardized.
"""

from __future__ import annotations

from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from config import CATEGORICAL_FEATURES, NUMERIC_FEATURES


def build_preprocessor() -> ColumnTransformer:
    """ColumnTransformer: one-hot for coded categories, scale numerics."""
    categorical_pipe = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="most_frequent")),
            (
                "onehot",
                OneHotEncoder(handle_unknown="ignore", sparse_output=False),
            ),
        ]
    )
    numeric_pipe = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]
    )
    return ColumnTransformer(
        transformers=[
            ("num", numeric_pipe, NUMERIC_FEATURES),
            ("cat", categorical_pipe, CATEGORICAL_FEATURES),
        ],
        remainder="drop",
        verbose_feature_names_out=False,
    )


def build_model_pipeline(classifier, preprocessor: ColumnTransformer | None = None):
    """Full pipeline: preprocessing + classifier, fit on raw feature frame."""
    return Pipeline(
        steps=[
            ("preprocess", preprocessor or build_preprocessor()),
            ("classifier", classifier),
        ]
    )
