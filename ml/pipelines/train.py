"""
train.py
--------
Train a baseline scam-prediction model, print evaluation metrics, and save
the model artifact to ml/models/model.joblib.

Features:
    - XGBoost classifier with RandomForest fallback (when XGBoost not installed).
    - Optional Stratified K-Fold cross-validation (``--cv-folds``, default 5).
    - Optional MLflow experiment tracking (requires ``pip install mlflow>=2.10.0``).

Usage:
    python -m ml.pipelines.train
    python -m ml.pipelines.train --dataset ml/datasets/sample_tokens.csv
    python -m ml.pipelines.train --dataset my_data.csv --output ml/models/my_model.joblib
    python -m ml.pipelines.train --cv-folds 5          # cross-validate with 5 folds
    python -m ml.pipelines.train --cv-folds 0          # skip cross-validation
"""

import argparse
import pathlib
import warnings

import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    roc_auc_score,
    precision_score,
    recall_score,
    classification_report,
)
from sklearn.model_selection import train_test_split, StratifiedKFold, cross_val_score

from ml.pipelines.data_loader import load_dataset
from ml.pipelines.feature_builder import build_features

# Suppress sklearn convergence / version warnings in demo runs
warnings.filterwarnings("ignore")

MODELS_DIR = pathlib.Path(__file__).resolve().parents[1] / "models"
DEFAULT_MODEL_PATH = MODELS_DIR / "model.joblib"


def train(
    dataset_path: str | pathlib.Path | None = None,
    output_path: str | pathlib.Path = DEFAULT_MODEL_PATH,
    test_size: float = 0.25,
    random_state: int = 42,
    cv_folds: int = 5,
) -> None:
    """End-to-end training pipeline.

    Steps
    -----
    1. Load dataset.
    2. Build feature matrix.
    3. (Optional) Stratified K-Fold cross-validation.
    4. Train / test split.
    5. Fit XGBoost classifier (falls back to RandomForest if XGBoost not installed).
    6. Evaluate and print metrics (AUC, precision, recall).
    7. Persist model artifact.
    8. (Optional) Log params + metrics to MLflow experiment ``d0xeddev-scam-model``.
    """
    # --- 1. Load ---
    df = load_dataset(dataset_path)

    # --- 2. Features ---
    X, y, feature_names = build_features(df, train=True)
    unique, counts = np.unique(y, return_counts=True)
    y_dist = dict(zip(unique.tolist(), counts.tolist()))
    print(f"[train] Feature matrix shape: {X.shape}, label distribution: {y_dist}")

    # --- 3. Split ---
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=test_size, random_state=random_state, stratify=y
    )
    print(f"[train] Train rows: {len(X_train)}, Test rows: {len(X_test)}")

    # --- 4. Fit ---
    # Try XGBoost first; fall back to scikit-learn RandomForest if unavailable.
    n_estimators = 200
    max_depth = 4
    try:
        from xgboost import XGBClassifier  # type: ignore

        model = XGBClassifier(
            n_estimators=n_estimators,
            max_depth=max_depth,
            learning_rate=0.1,
            eval_metric="logloss",
            random_state=random_state,
        )
        model_name = "XGBClassifier"
    except ImportError:
        max_depth = 6
        model = RandomForestClassifier(
            n_estimators=n_estimators,
            max_depth=max_depth,
            random_state=random_state,
            class_weight="balanced",
        )
        model_name = "RandomForestClassifier"

    # --- 4a. Cross-validation (optional) ---
    cv_mean_auc: float | None = None
    cv_std_auc: float | None = None
    if cv_folds > 0:
        min_rows_for_cv = cv_folds * 2
        if len(X) < min_rows_for_cv:
            print(
                f"[train] Skipping cross-validation: dataset too small "
                f"({len(X)} rows < {min_rows_for_cv} required for {cv_folds} folds)."
            )
        else:
            print(f"[train] Running {cv_folds}-fold stratified cross-validation ...")
            skf = StratifiedKFold(n_splits=cv_folds, shuffle=True, random_state=random_state)
            cv_scores = cross_val_score(model, X, y, cv=skf, scoring="roc_auc")
            cv_mean_auc = float(cv_scores.mean())
            cv_std_auc = float(cv_scores.std())
            fold_strs = ", ".join(f"{s:.4f}" for s in cv_scores)
            print(f"[train]   Per-fold AUC: [{fold_strs}]")
            print(f"[train]   Mean AUC: {cv_mean_auc:.4f} ± {cv_std_auc:.4f}")

    print(f"[train] Fitting {model_name} ...")
    model.fit(X_train, y_train)

    # --- 5. Evaluate ---
    y_prob = model.predict_proba(X_test)[:, 1]
    y_pred = (y_prob >= 0.5).astype(int)

    # Handle edge cases for tiny sample datasets gracefully
    if len(np.unique(y_test)) < 2:
        print("[train] WARNING: only one class in test set – skipping AUC.")
        auc = float("nan")
    else:
        auc = roc_auc_score(y_test, y_prob)

    precision = precision_score(y_test, y_pred, zero_division=0)
    recall = recall_score(y_test, y_pred, zero_division=0)

    print(f"\n[train] === Evaluation Results ===")
    print(f"  AUC:       {auc:.4f}" if not np.isnan(auc) else "  AUC:       N/A (single class in test)")
    print(f"  Precision: {precision:.4f}")
    print(f"  Recall:    {recall:.4f}")
    print(f"\n{classification_report(y_test, y_pred, zero_division=0)}")

    # --- 6. Save ---
    output_path = pathlib.Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, output_path)
    print(f"[train] Model saved to {output_path}")

    # --- 7. MLflow tracking (optional) ---
    try:
        import mlflow  # type: ignore

        mlflow.set_experiment("d0xeddev-scam-model")
        with mlflow.start_run():
            mlflow.log_param("model_name", model_name)
            mlflow.log_param("n_estimators", n_estimators)
            mlflow.log_param("max_depth", max_depth)
            mlflow.log_param("test_size", test_size)
            mlflow.log_param("cv_folds", cv_folds)
            if not np.isnan(auc):
                mlflow.log_metric("auc", auc)
            mlflow.log_metric("precision", precision)
            mlflow.log_metric("recall", recall)
            if cv_mean_auc is not None:
                mlflow.log_metric("cv_mean_auc", cv_mean_auc)
            mlflow.sklearn.log_model(model, "model")
            print("[train] MLflow run logged.")
    except ImportError:
        print("[train] MLflow not installed — skipping experiment tracking.")


def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Train the D0XEDDEV scam-prediction model.")
    parser.add_argument(
        "--dataset",
        default=None,
        help="Path to dataset CSV/JSON (default: ml/datasets/sample_tokens.csv)",
    )
    parser.add_argument(
        "--output",
        default=str(DEFAULT_MODEL_PATH),
        help="Path to save the model artifact (default: ml/models/model.joblib)",
    )
    parser.add_argument(
        "--test-size",
        type=float,
        default=0.25,
        help="Fraction of data to hold out for testing (default: 0.25)",
    )
    parser.add_argument(
        "--cv-folds",
        type=int,
        default=5,
        help="Number of stratified K-Fold cross-validation folds (default: 5, set 0 to disable)",
    )
    return parser.parse_args()


if __name__ == "__main__":
    args = _parse_args()
    train(
        dataset_path=args.dataset,
        output_path=args.output,
        test_size=args.test_size,
        cv_folds=args.cv_folds,
    )
