"""Model evaluation: metrics, confusion matrix, ROC curve, reports."""

from __future__ import annotations

import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")  # headless rendering for CI/servers

import matplotlib.pyplot as plt
import numpy as np
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)


def compute_metrics(y_true, y_pred, y_proba) -> dict:
    """Full metric set for a binary classifier."""
    tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()
    return {
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "precision": float(precision_score(y_true, y_pred, zero_division=0)),
        "recall": float(recall_score(y_true, y_pred, zero_division=0)),
        "specificity": float(tn / (tn + fp)) if (tn + fp) else 0.0,
        "f1": float(f1_score(y_true, y_pred, zero_division=0)),
        "roc_auc": float(roc_auc_score(y_true, y_proba)),
        "confusion_matrix": {
            "tn": int(tn),
            "fp": int(fp),
            "fn": int(fn),
            "tp": int(tp),
        },
    }


def plot_confusion_matrix(cm: np.ndarray, out_path: Path, title: str) -> Path:
    fig, ax = plt.subplots(figsize=(5, 4))
    im = ax.imshow(cm, cmap="Blues")
    ax.set_xticks([0, 1], ["Predicted 0", "Predicted 1"])
    ax.set_yticks([0, 1], ["Actual 0", "Actual 1"])
    ax.set_xlabel("Predicted")
    ax.set_ylabel("Actual")
    ax.set_title(title)
    for i in range(2):
        for j in range(2):
            ax.text(j, i, cm[i, j], ha="center", va="center", color="white" if cm[i, j] > cm.max() / 2 else "black")
    fig.colorbar(im, ax=ax)
    fig.tight_layout()
    fig.savefig(out_path, dpi=150)
    plt.close(fig)
    return out_path


def plot_roc_curve(y_true, y_proba, out_path: Path, title: str, auc: float) -> Path:
    fpr, tpr, _ = roc_curve(y_true, y_proba)
    fig, ax = plt.subplots(figsize=(5, 4))
    ax.plot(fpr, tpr, label=f"ROC curve (AUC = {auc:.3f})")
    ax.plot([0, 1], [0, 1], linestyle="--", color="gray", label="Random classifier")
    ax.set_xlabel("False positive rate")
    ax.set_ylabel("True positive rate")
    ax.set_title(title)
    ax.legend(loc="lower right")
    fig.tight_layout()
    fig.savefig(out_path, dpi=150)
    plt.close(fig)
    return out_path


def write_classification_report(y_true, y_pred, out_path: Path, model_name: str) -> Path:
    report = classification_report(
        y_true, y_pred, target_names=["absence", "presence"], digits=4
    )
    text = f"Classification report — {model_name}\n\n{report}"
    out_path.write_text(text, encoding="utf-8")
    return out_path


def write_metrics_json(metrics: dict, out_path: Path) -> Path:
    out_path.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    return out_path


def write_comparison_report(
    cv_results: dict, test_results: dict, out_path: Path
) -> Path:
    lines = [
        "# Model comparison report",
        "",
        "Models were compared using 5-fold stratified cross-validation on the",
        "training split (ROC-AUC), then refit on the full training split and",
        "evaluated once on the held-out test split.",
        "",
        "## Cross-validation (training data)",
        "",
        "| Model | ROC-AUC (mean ± std) | Accuracy (mean ± std) |",
        "| --- | --- | --- |",
    ]
    for name, res in cv_results.items():
        lines.append(
            f"| {name} | {res['roc_auc_mean']:.4f} ± {res['roc_auc_std']:.4f} "
            f"| {res['accuracy_mean']:.4f} ± {res['accuracy_std']:.4f} |"
        )
    lines += [
        "",
        "## Held-out test results",
        "",
        "| Model | Accuracy | Precision | Recall | Specificity | F1 | ROC-AUC |",
        "| --- | --- | --- | --- | --- | --- | --- |",
    ]
    for name, m in test_results.items():
        lines.append(
            f"| {name} | {m['accuracy']:.4f} | {m['precision']:.4f} "
            f"| {m['recall']:.4f} | {m['specificity']:.4f} | {m['f1']:.4f} "
            f"| {m['roc_auc']:.4f} |"
        )
    lines += [
        "",
        "## Notes",
        "",
        "- Selection used cross-validated ROC-AUC on training data only; the",
        "  test split was touched exactly once per model, after fitting.",
        "- `num` values 1-4 were mapped to the positive class (presence of",
        "  angiographic heart disease, >50% diameter narrowing).",
        "- These are educational metrics on a small, demographically skewed",
        "  cohort — not clinical performance estimates.",
        "",
    ]
    out_path.write_text("\n".join(lines), encoding="utf-8")
    return out_path
