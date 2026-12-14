"""Dataset loading and inspection for the CardioAI ML pipeline."""

from __future__ import annotations

import pandas as pd

from config import (
    FEATURE_COLUMNS,
    RAW_DATA_PATH,
    TARGET_COLUMN,
    TARGET_NEGATIVE_VALUE,
    TARGET_POSITIVE_VALUES,
)

RAW_COLUMN_NAMES = FEATURE_COLUMNS + [TARGET_COLUMN]


def load_raw_frame(path=None) -> pd.DataFrame:
    """Load processed.cleveland.data as a raw DataFrame.

    The file has no header; '?' marks missing values (6 rows affected,
    concentrated in `ca` and `thal`). Columns keep dataset-native codes.
    """
    path = path or RAW_DATA_PATH
    df = pd.read_csv(
        path,
        names=RAW_COLUMN_NAMES,
        na_values="?",
        keep_default_na=True,
    )
    # Coerce to numeric — '?' already became NaN.
    for col in df.columns:
        df[col] = pd.to_numeric(df[col], errors="coerce")
    return df


def to_binary_target(df: pd.DataFrame) -> pd.Series:
    """Map angiographic `num` (0-4) to binary presence (0/1).

    num == 0 -> 0 (absence, <50% diameter narrowing)
    num in {1,2,3,4} -> 1 (presence, >50% narrowing)
    """
    target = df[TARGET_COLUMN]
    invalid = ~target.isin([TARGET_NEGATIVE_VALUE, *TARGET_POSITIVE_VALUES])
    if invalid.any():
        raise ValueError(
            f"Unexpected target values: {sorted(target[invalid].unique())}"
        )
    return (target > TARGET_NEGATIVE_VALUE).astype(int).rename("target")


def load_dataset(path=None) -> tuple[pd.DataFrame, pd.Series]:
    """Return (features DataFrame, binary target Series)."""
    df = load_raw_frame(path)
    X = df[FEATURE_COLUMNS].copy()
    y = to_binary_target(df)
    return X, y


def inspect_dataset(X: pd.DataFrame, y: pd.Series) -> dict:
    """Compute dataset statistics used in reports and metadata."""
    return {
        "n_rows": int(len(X)),
        "n_features": int(X.shape[1]),
        "feature_names": list(X.columns),
        "missing_counts": {c: int(X[c].isna().sum()) for c in X.columns if X[c].isna().any()},
        "duplicate_rows": int(X.duplicated().sum()),
        "target_distribution": {
            int(k): int(v) for k, v in y.value_counts().sort_index().items()
        },
        "class_balance_ratio": round(
            float(y.value_counts(normalize=True).max()
                  / y.value_counts(normalize=True).min()), 3
        ),
        "dtypes": {c: str(X[c].dtype) for c in X.columns},
    }
