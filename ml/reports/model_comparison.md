# Model comparison report

Models were compared using 5-fold stratified cross-validation on the
training split (ROC-AUC), then refit on the full training split and
evaluated once on the held-out test split.

## Cross-validation (training data)

| Model | ROC-AUC (mean ± std) | Accuracy (mean ± std) |
| --- | --- | --- |
| logistic_regression | 0.9065 ± 0.0197 | 0.8470 ± 0.0216 |
| random_forest | 0.8985 ± 0.0318 | 0.8138 ± 0.0308 |
| decision_tree | 0.8009 ± 0.0448 | 0.7355 ± 0.0274 |

## Held-out test results

| Model | Accuracy | Precision | Recall | Specificity | F1 | ROC-AUC |
| --- | --- | --- | --- | --- | --- | --- |
| logistic_regression | 0.8689 | 0.8125 | 0.9286 | 0.8182 | 0.8667 | 0.9578 |
| random_forest | 0.8852 | 0.8387 | 0.9286 | 0.8485 | 0.8814 | 0.9524 |
| decision_tree | 0.7377 | 0.6765 | 0.8214 | 0.6667 | 0.7419 | 0.8598 |

## Notes

- Selection used cross-validated ROC-AUC on training data only; the
  test split was touched exactly once per model, after fitting.
- `num` values 1-4 were mapped to the positive class (presence of
  angiographic heart disease, >50% diameter narrowing).
- These are educational metrics on a small, demographically skewed
  cohort — not clinical performance estimates.
