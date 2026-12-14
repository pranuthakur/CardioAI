# CardioAI ML pipeline

Dataset → preprocessing → training → evaluation → exported pipeline.

## Layout

```
ml/
  data/raw/            # Original UCI files (committed, small)
  data/processed/      # Generated frames (gitignored)
  src/
    config.py          # Paths, dataset facts, feature/code documentation
    data_loader.py     # Raw CSV loading, binary target mapping, inspection
    preprocessing.py   # ColumnTransformer + model pipeline builders
    train.py           # CV model comparison, selection, test eval, export
    evaluate.py        # Metrics, figures, reports
    predict.py         # Artifact loading + inference helpers
  artifacts/           # cardioai_model.joblib + metadata JSON (committed)
  reports/             # figures/ + metrics/ + model_comparison.md
  tests/               # pytest suite
```

## Quickstart

```bash
pip install -r requirements.txt
cd ml
python -m src.train      # trains, evaluates, writes artifacts + reports
python -m pytest tests -q
```

## Dataset

UCI ML Repository — Heart Disease, `processed.cleveland.data`
(303 instances, 13 features + `num` target). License: **CC BY 4.0**.
Citation and full documentation: `src/config.py` and
`data/raw/heart-disease.names`.

- Missing values: `?` → NaN; only `ca` (4) and `thal` (2) affected.
- Target: `num` 0 → absence; `num` ∈ {1,2,3,4} → presence (binary).
- Dataset-native codes are preserved end-to-end: `cp` ∈ 1–4,
  `slope` ∈ 1–3, `thal` ∈ {3,6,7}, `sex` 0/1, booleans as 0/1.

## Pipeline

`ColumnTransformer` inside a single `Pipeline`:

- **Categorical** (`sex, cp, fbs, restecg, exang, slope, thal`):
  most-frequent imputation → one-hot encoding.
- **Numeric** (`age, trestbps, chol, thalach, oldpeak, ca`):
  median imputation → standard scaling.

All statistics are fit on the training split only — no leakage.
The entire fitted pipeline is exported via joblib, so inference uses
exactly the training-time preprocessing and feature order.

## Models & selection

Candidates: Logistic Regression, Random Forest, Decision Tree.
Selection = highest mean **ROC-AUC** from 5-fold stratified CV on the
training split (seed 42). Final metrics are computed once on the
held-out 20% test split. See `reports/model_comparison.md` and
`artifacts/cardioai_model_metadata.json` for actual numbers.

## Serving

The FastAPI service in `ml_service/` loads `artifacts/cardioai_model.joblib`
through `src/predict.py`. Do not serve the artifact any other way —
`predict()` guarantees identical preprocessing/ordering.
