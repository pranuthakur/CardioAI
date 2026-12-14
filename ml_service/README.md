# CardioAI ML inference service

FastAPI wrapper around the trained CardioAI pipeline
(`ml/artifacts/cardioai_model.joblib`).

## Endpoints

### `GET /health`

```json
{ "status": "ok", "service": "cardioai-ml-service", "version": "1.0.0", "model_loaded": true }
```

`status` is `"degraded"` and `model_loaded` false when the artifact is
missing or unreadable.

### `POST /predict`

Request body — same shape as the Next.js frontend contract:

```json
{
  "age": 63, "sex": "male", "cp": 1, "trestbps": 145, "chol": 233,
  "fbs": true, "restecg": 2, "thalach": 150, "exang": false,
  "oldpeak": 2.3, "slope": 3, "ca": 0, "thal": 6
}
```

- `sex`: `"male"` | `"female"` (mapped to dataset codes 1/0)
- `cp`: 1–4, `slope`: 1–3, `thal`: {3,6,7}, `restecg`: 0–2 (dataset-native)
- `ca`: 0–3 or `null` (missing → pipeline median imputation)
- `fbs`, `exang`: booleans

Response `200`:

```json
{
  "success": true,
  "prediction": {
    "predicted_class": 1,
    "probability": 0.83,
    "risk_category": "high"
  },
  "model": { "name": "CardioAI", "version": "1.0.0", "algorithm": "logistic_regression" },
  "disclaimer": "Educational purposes only. ..."
}
```

Errors: `422` validation · `503` model unavailable · `500` prediction failure.

## Run locally

```bash
pip install -r requirements.txt
cd ml_service
uvicorn app.main:app --reload --port 8000
```

Interactive Swagger, ReDoc, and OpenAPI endpoints are disabled by the service configuration.

## Configuration (env vars)

| Variable | Default | Purpose |
| --- | --- | --- |
| `CARDIOAI_MODEL_PATH` | `ml/artifacts/cardioai_model.joblib` | Artifact location |
| `CARDIOAI_MODEL_METADATA_PATH` | `ml/artifacts/cardioai_model_metadata.json` | Metadata location |

## Docker

Build context is the **repo root** (the image needs `ml/`):

```bash
docker build -f ml_service/Dockerfile -t cardioai-ml .
docker run -p 8000:8000 cardioai-ml
```

## Tests

```bash
cd ml_service && python -m pytest tests -q
```
