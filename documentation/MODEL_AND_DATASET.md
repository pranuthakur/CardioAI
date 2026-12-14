# Dataset & Model Report (Phase 2 — actual results)

## Dataset source (verified)

- **Repository:** UCI Machine Learning Repository — *Heart Disease* (dataset id 45)
- **File used:** `processed.cleveland.data` (the only ML-processed subset)
- **URL:** https://archive.ics.uci.edu/dataset/45/heart+disease
- **License:** Creative Commons Attribution 4.0 International (CC BY 4.0)
- **Citation:** Detrano et al. (1989), *American Journal of Cardiology*, 64, 304–310
- **Collection:** Cleveland Clinic Foundation; donors named in `heart-disease.names`
- **Raw file preserved at:** `ml/data/raw/` (original + `.names` documentation)

## Records & features

- **303 instances**, 13 features + target `num`.
- Missing values: `?` → NaN. **`ca`: 4 missing, `thal`: 2 missing** (6 total).
- Duplicates: see `ml/src/data_loader.inspect_dataset` output (documented, not dropped —
  identical clinical profiles are plausible).

### Feature list (dataset-native codes)

| Feature | Type | Codes / units |
| --- | --- | --- |
| age | numeric | years |
| sex | categorical | 0=female, 1=male |
| cp | categorical | 1=typical angina, 2=atypical angina, 3=non-anginal, 4=asymptomatic |
| trestbps | numeric | mm Hg |
| chol | numeric | mg/dL |
| fbs | categorical | 0/1 (fasting sugar >120 mg/dL) |
| restecg | categorical | 0=normal, 1=ST-T abnormality, 2=LVH (Estes) |
| thalach | numeric | bpm |
| exang | categorical | 0/1 exercise-induced angina |
| oldpeak | numeric | mm ST depression |
| slope | categorical | 1=upsloping, 2=flat, 3=downsloping |
| ca | numeric | 0–3 vessels (fluoroscopy) |
| thal | categorical | 3=normal, 6=fixed defect, 7=reversible defect |

> Phase 1's form assumed 0-indexed `cp`/`slope`. The raw dataset uses **1-indexed**
> codes, so the form, Zod schema and service were updated to match the verified
> dataset — see `git` history for the diff.

## Target mapping

`num` (angiographic disease status): **0 → 0 (absence, <50% narrowing); 1–4 → 1
(presence, >50% narrowing)** — the standard binary convention from the dataset
documentation. Class distribution: **164 absence / 139 presence** (ratio ≈ 1.18 —
mild imbalance, handled by stratified splitting; no resampling applied).

## Preprocessing

Single sklearn `Pipeline` = `ColumnTransformer` + classifier:

- Categorical (7 cols): most-frequent imputation → one-hot.
- Numeric (6 cols): median imputation → `StandardScaler`.
- Fitted **only on the training split** (80/20 stratified, seed 42, 5-fold
  stratified CV for selection). Exported whole via joblib — inference cannot
  diverge from training preprocessing.

## Models trained & compared

Logistic Regression (L2, max_iter=2000), Random Forest (300 trees, depth 8,
min_leaf 3), Decision Tree (depth 5, min_leaf 5).

### Actual measured results

| Model | CV ROC-AUC | Test Accuracy | Test Precision | Test Recall | Test Specificity | Test F1 | Test ROC-AUC |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Logistic Regression | **0.9065** | 0.8689 | 0.8125 | 0.9286 | 0.8182 | 0.8667 | **0.9578** |
| Random Forest | 0.8985 | **0.8852** | 0.8387 | 0.9286 | 0.8485 | 0.8814 | 0.9524 |
| Decision Tree | 0.8009 | 0.7377 | 0.6765 | 0.8214 | 0.6667 | 0.7419 | 0.8598 |

Full numbers: `ml/reports/model_comparison.md`,
`ml/reports/metrics/test_metrics.json`,
`ml/artifacts/cardioai_model_metadata.json`.
Figures: `ml/reports/figures/{confusion_matrix,roc_curve}.png`.

### Selection reasoning

Logistic Regression was selected on **cross-validated ROC-AUC** (0.9065 vs
0.8985 RF, 0.8009 DT) — the pre-registered criterion. Random Forest had a
slightly higher test accuracy (0.8852 vs 0.8689) but lower CV AUC; selecting
on a single test metric would be test-set peeking, so CV AUC decided.
Logistic regression also offers calibrated probabilities and interpretability,
which suits an educational demo.

### Error interpretation (test set, n=61)

Confusion matrix for the selected model: **TP=26, TN=27, FP=6, FN=2**.

- **False positives (6):** patients without angiographic disease flagged as
  higher-risk — cause unnecessary worry/workup in a real setting; here it
  motivates the educational disclaimer.
- **False negatives (2):** patients with disease scored below threshold —
  the more dangerous error clinically, which is why recall (0.9286) matters
  and why the app must never be used for actual screening.

## Artifacts

- `ml/artifacts/cardioai_model.joblib` — fitted pipeline (preprocessing + LR)
- `ml/artifacts/cardioai_model_metadata.json` — features, codes, metrics,
  dataset provenance, license, disclaimer (machine-readable)

## Limitations (unchanged, still apply)

- 303 patients, mostly male, largely from one US clinic — poor
the generalizability to other populations, sexes and healthcare systems.
- `num` grades 1–4 were collapsed to binary presence per the standard
  convention; severity information is discarded.
- Test set is only 61 patients — metric confidence intervals are wide.
- **Not clinically validated. Do not use for healthcare decisions.**
