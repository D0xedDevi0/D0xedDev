"""
train.py
--------
Train a baseline scam-prediction model, print evaluation metrics, and save
the model artifact to ml/models/model.joblib.

Usage:
    python -m ml.pipelines.train
    python -m ml.pipelines.train --dataset ml/datasets/sample_tokens.csv
    python -m ml.pipelines.train --dataset my_data.csv --output ml/models/my_model.joblib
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
from sklearn.model_selection import train_test_split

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
) -> None:
    """End-to-end training pipeline.

    Steps
    -----
    1. Load dataset.
    2. Build feature matrix.
    3. Train / test split.
    4. Fit baseline RandomForest classifier.
    5. Evaluate and print metrics (AUC, precision, recall).
    6. Persist model artifact.

    TODO: swap RandomForest for XGBoost once the dataset is large enough
          (>10 k rows) and hyper-parameter search is justified.
    TODO: add cross-validation instead of a single hold-out split.
    TODO: log metrics to MLflow or Weights & Biases for experiment tracking.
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
    try:
        from xgboost import XGBClassifier  # type: ignore

        model = XGBClassifier(
            n_estimators=200,
            max_depth=4,
            learning_rate=0.1,
            eval_metric="logloss",
            random_state=random_state,
        )
        model_name = "XGBClassifier"
    except ImportError:
        model = RandomForestClassifier(
            n_estimators=200,
            max_depth=6,
            random_state=random_state,
            class_weight="balanced",
        )
        model_name = "RandomForestClassifier"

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
    return parser.parse_args()


if __name__ == "__main__":
    args = _parse_args()
    train(
        dataset_path=args.dataset,
        output_path=args.output,
        test_size=args.test_size,
    )
