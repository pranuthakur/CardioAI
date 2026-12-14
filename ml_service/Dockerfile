# CardioAI ML inference service — container image.
# Build context must be the REPOSITORY ROOT so ml/artifacts is available:
#   docker build -f ml_service/Dockerfile -t cardioai-ml .

FROM python:3.12-slim

WORKDIR /app

# Install service + ML pipeline deps first for layer caching.
COPY ml_service/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

# Copy the ML pipeline source and the trained artifact.
COPY ml/src ./ml/src
COPY ml/artifacts ./ml/artifacts
COPY ml_service/app ./ml_service/app

ENV CARDIOAI_MODEL_PATH=/app/ml/artifacts/cardioai_model.joblib
ENV CARDIOAI_MODEL_METADATA_PATH=/app/ml/artifacts/cardioai_model_metadata.json

EXPOSE 8000

CMD ["sh", "-c", "uvicorn ml_service.app.main:app --host 0.0.0.0 --port \"${PORT:-8000}\""]
