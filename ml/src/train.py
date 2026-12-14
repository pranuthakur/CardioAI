"""Train candidate models, select by CV, evaluate on held-out test, export."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, roc_auc_score
from sklearn.model_selection import StratifiedKFold, cross_validate, train_test_split
from sklearn.tree import DecisionTreeClassifier

sys.path.insert(0, str(Path(__file__).resolve().parent))

from config import (  # noqa: E402
    ARTIFACTS_DIR,
    CODE_DOCUMENTATION,
    CV_FOLDS,
    DATASET_CITATION,
    DATASET_LICENSE,
    DATASET_NAME,
    DATASET_SOURCE_URL,
    DATASET_SUBSET,
    FIGURES_DIR,
    FEATURE_COLUMNS,
    METRICS_DIR,
    MODEL_ARTIFACT_PATH,
    MODEL_METADATA_PATH,
    RANDOM_STATE,
    REPORTS_DIR,
    TARGET_NAMES,
    TEST_SIZE,
)
from data_loader import inspect_dataset, load_dataset  # noqa: E402
from evaluate import (  # noqa: E402
    compute_metrics,
    plot_confusion_matrix,
    plot_roc_curve,
    write_classification_report,
    write_comparison_report,
    write_metrics_json,
)
from preprocessing import build_model_pipeline  # noqa: E402

MODELS = {
    "logistic_regression": LogisticRegression(
        max_iter=2000, random_state=RANDOM_STATE
    ),
    "random_forest": RandomForestClassifier(
        n_estimators=300,
        max_depth=8,
        min_samples_leaf=3,
        random_state=RANDOM_STATE,
        n_jobs=-1,
    ),
    "decision_tree": DecisionTreeClassifier(
        max_depth=5,
        min_samples_leaf=5,
        random_state=RANDOM_STATE,
    ),
}


def main() -> None:
    X, y = load_dataset()
    stats = inspect_dataset(X, y)
    print(f"Dataset: {stats['n_rows']} rows, {stats['n_features']} features")
    print(f"Missing: {stats['missing_counts']}")
    print(f"Target distribution: {stats['target_distribution']}")

    # Stratified split — preprocessing statistics are only ever fit inside
    # pipelines on the training fold, so there is no leakage.
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=TEST_SIZE, random_state=RANDOM_STATE, stratify=y
    )
    print(
        f"Split: train={len(X_train)} (pos={int(y_train.sum())}), "
        f"test={len(X_test)} (pos={int(y_test.sum())})"
    )

    cv = StratifiedKFold(n_splits=CV_FOLDS, shuffle=True, random_state=RANDOM_STATE)
    cv_results, test_results, fitted = {}, {}, {}

    for name, clf in MODELS.items():
        pipe = build_model_pipeline(clf)
        scores = cross_validate(
            pipe,
            X_train,
            y_train,
            cv=cv,
            scoring=["roc_auc", "accuracy"],
            n_jobs=-1,
        )
        cv_results[name] = {
            "roc_auc_mean": float(scores["test_roc_auc"].mean()),
            "roc_auc_std": float(scores["test_roc_auc"].std()),
            "accuracy_mean": float(scores["test_accuracy"].mean()),
            "accuracy_std": float(scores["test_accuracy"].std()),
        }
        print(f"{name}: CV ROC-AUC={cv_results[name]['roc_auc_mean']:.4f}")

        pipe.fit(X_train, y_train)
        proba = pipe.predict_proba(X_test)[:, 1]
        pred = (proba >= 0.5).astype(int)
        test_results[name] = compute_metrics(y_test, pred, proba)
        fitted[name] = pipe
        print(
            f"{name}: test acc={test_results[name]['accuracy']:.4f} "
            f"auc={test_results[name]['roc_auc']:.4f}"
        )

    # Selection: highest mean CV ROC-AUC (ties -> higher CV accuracy).
    best_name = max(
        cv_results,
        key=lambda n: (
            cv_results[n]["roc_auc_mean"],
            cv_results[n]["accuracy_mean"],
        ),
    )
    best_pipe = fitted[best_name]
    print(f"\nSelected model: {best_name}")

    # Final evaluation of the selected model on the held-out test split.
    y_proba = best_pipe.predict_proba(X_test)[:, 1]
    y_pred = (y_proba >= 0.5).astype(int)
    final_metrics = compute_metrics(y_test, y_pred, y_proba)

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    FIGURES_DIR.mkdir(parents=True, exist_ok=True)
    METRICS_DIR.mkdir(parents=True, exist_ok=True)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)

    joblib.dump(best_pipe, MODEL_ARTIFACT_PATH)
    print(f"Saved artifact -> {MODEL_ARTIFACT_PATH}")

    cm = np.array(
        [
            [final_metrics["confusion_matrix"]["tn"], final_metrics["confusion_matrix"]["fp"]],
            [final_metrics["confusion_matrix"]["fn"], final_metrics["confusion_matrix"]["tp"]],
        ]
    )
    plot_confusion_matrix(
        cm,
        FIGURES_DIR / "confusion_matrix.png",
        f"Confusion matrix — {best_name} (test)",
    )
    plot_roc_curve(
        y_test,
        y_proba,
        FIGURES_DIR / "roc_curve.png",
        f"ROC curve — {best_name} (test)",
        final_metrics["roc_auc"],
    )
    write_classification_report(
        y_test,
        y_pred,
        METRICS_DIR / f"classification_report_{best_name}.txt",
        best_name,
    )
    write_metrics_json(
        {"model": best_name, "test": final_metrics, "cv": cv_results},
        METRICS_DIR / "test_metrics.json",
    )
    write_comparison_report(cv_results, test_results, REPORTS_DIR / "model_comparison.md")

    # Feature names after preprocessing (for API/service contract checks).
    try:
        feature_names_out = list(best_pipe[:-1].get_feature_names_out())
    except Exception:
        feature_names_out = FEATURE_COLUMNS

    metadata = {
        "model_name": "cardioai",
        "version": "1.0.0",
        "algorithm": best_name,
        "created_at": str(np.datetime64("now")),
        "dataset": {
            "name": DATASET_NAME,
            "subset_file": DATASET_SUBSET,
            "source_url": DATASET_SOURCE_URL,
            "license": DATASET_LICENSE,
            "citation": DATASET_CITATION,
            "n_instances": stats["n_rows"],
            "n_features": stats["n_features"],
            "missing_counts": stats["missing_counts"],
            "target_mapping": {
                "raw_values": {"0": "absence (<50% narrowing)", "1-4": "presence (>50% narrowing)"},
                "binary": {"0": TARGET_NAMES[0], "1": TARGET_NAMES[1]},
            },
            "class_distribution": stats["target_distribution"],
            "class_balance_ratio": stats["class_balance_ratio"],
            "demographic_limitations": (
                "Mostly male, largely Caucasian patients aged 29-77; results do "
                "not generalize to all populations."
            ),
        },
        "features": {
            "input_columns": FEATURE_COLUMNS,
            "categorical": ["sex", "cp", "fbs", "restecg", "exang", "slope", "thal"],
            "numeric": ["age", "trestbps", "chol", "thalach", "oldpeak", "ca"],
            "preprocessed_feature_names": feature_names_out,
            "code_documentation": CODE_DOCUMENTATION,
        },
        "preprocessing": {
            "categorical_strategy": "one-hot (most-frequent imputation)",
            "numeric_strategy": "median imputation + standard scaling",
            "fitted_on": "training split only (no leakage)",
        },
        "training": {
            "random_state": RANDOM_STATE,
            "test_size": TEST_SIZE,
            "cv_folds": CV_FOLDS,
            "cv_results": cv_results,
            "selection_criterion": "highest mean CV ROC-AUC",
        },
        "evaluation": {
            "test_metrics": final_metrics,
            "cv_results": cv_results,
            "test_results_all_models": test_results,
            "confusion_matrix": final_metrics["confusion_matrix"],
        },
        "disclaimer": (
            "Educational demonstration only. Not a medical diagnosis, screening "
            "service, or substitute for professional advice."
        ),
    }
    MODEL_METADATA_PATH.write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    print(f"Saved metadata -> {MODEL_METADATA_PATH}")


if __name__ == "__main__":
    main()
