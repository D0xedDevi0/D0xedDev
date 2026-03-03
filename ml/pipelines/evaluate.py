"""
ml/pipelines/evaluate.py
------------------------
Evaluation script for the trained scam-detection model.

Loads the saved model artifact from ``ml/models/model.joblib``, scores a
test dataset, prints a classification report + ROC-AUC, confusion matrix,
and saves the full results to ``ml/models/evaluation.json``.

Usage::

    python -m ml.pipelines.evaluate
    python -m ml.pipelines.evaluate --dataset ml/datasets/sample_tokens.csv
    python -m ml.pipelines.evaluate --model ml/models/my_model.joblib
"""

from __future__ import annotations

import argparse
import json
import pathlib
import warnings
from datetime import datetime, timezone

import joblib
import numpy as np
from sklearn.metrics import (
    classification_report,
    confusion_matrix,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split

from ml.pipelines.data_loader import load_dataset
from ml.pipelines.feature_builder import build_features

warnings.filterwarnings("ignore")

MODELS_DIR = pathlib.Path(__file__).resolve().parents[1] / "models"
DEFAULT_MODEL_PATH = MODELS_DIR / "model.joblib"
DEFAULT_EVAL_PATH = MODELS_DIR / "evaluation.json"


def evaluate(
    model_path: str | pathlib.Path = DEFAULT_MODEL_PATH,
    dataset_path: str | pathlib.Path | None = None,
    output_path: str | pathlib.Path = DEFAULT_EVAL_PATH,
    test_size: float = 0.25,
    random_state: int = 42,
) -> dict:
    """Evaluate the saved model and persist results to JSON.

    Parameters
    ----------
    model_path:
        Path to the joblib model artifact.
    dataset_path:
        Path to the evaluation dataset (CSV or JSON).  Defaults to the
        bundled ``sample_tokens.csv``.
    output_path:
        Where to save the JSON evaluation report.
    test_size:
        Fraction of data to use as test set (same split as training for
        comparable metrics on the default dataset).
    random_state:
        Random seed for reproducibility of the train/test split.

    Returns
    -------
    dict
        Evaluation results dict (same content written to *output_path*).

    Raises
    ------
    FileNotFoundError
        If the model artifact does not exist.
    """
    model_path = pathlib.Path(model_path)
    if not model_path.exists():
        raise FileNotFoundError(
            f"Model artifact not found: {model_path}\n"
            "Train the model first: python -m ml.pipelines.train"
        )

    print(f"[evaluate] Loading model from {model_path}")
    model = joblib.load(model_path)

    # --- Load & transform dataset ---
    df = load_dataset(dataset_path)
    X, y, feature_names = build_features(df, train=True)

    # Use the same split used during training so metrics are comparable
    _, X_test, _, y_test = train_test_split(
        X, y, test_size=test_size, random_state=random_state, stratify=y
    )
    print(f"[evaluate] Test set size: {len(X_test)} rows")

    # --- Predict ---
    y_prob = model.predict_proba(X_test)[:, 1]
    y_pred = (y_prob >= 0.5).astype(int)

    # --- Metrics ---
    has_both_classes = len(np.unique(y_test)) >= 2

    auc = float(roc_auc_score(y_test, y_prob)) if has_both_classes else None
    precision = float(precision_score(y_test, y_pred, zero_division=0))
    recall = float(recall_score(y_test, y_pred, zero_division=0))
    cm = confusion_matrix(y_test, y_pred).tolist()
    report = classification_report(y_test, y_pred, zero_division=0, output_dict=True)

    # --- Print ---
    print(f"\n[evaluate] === Evaluation Results ===")
    if auc is not None:
        print(f"  ROC-AUC  : {auc:.4f}")
    else:
        print("  ROC-AUC  : N/A (single class in test set)")
    print(f"  Precision: {precision:.4f}")
    print(f"  Recall   : {recall:.4f}")
    print(f"\nConfusion matrix:\n  TN={cm[0][0]}  FP={cm[0][1]}\n  FN={cm[1][0]}  TP={cm[1][1]}")
    print(f"\n{classification_report(y_test, y_pred, zero_division=0)}")

    # --- Feature importances (if available) ---
    importances: dict[str, float] = {}
    if hasattr(model, "feature_importances_"):
        importances = {
            name: round(float(imp), 6)
            for name, imp in zip(feature_names, model.feature_importances_)
        }
        print("[evaluate] Feature importances:")
        for name, imp in sorted(importances.items(), key=lambda kv: -kv[1]):
            print(f"  {name:<30} {imp:.4f}")

    # --- Persist ---
    results = {
        "evaluated_at": datetime.now(timezone.utc).isoformat(),
        "model_path": str(model_path),
        "dataset_path": str(dataset_path) if dataset_path else "auto",
        "test_size": test_size,
        "n_test_samples": int(len(X_test)),
        "roc_auc": auc,
        "precision": precision,
        "recall": recall,
        "confusion_matrix": cm,
        "classification_report": report,
        "feature_importances": importances,
    }

    output_path = pathlib.Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open("w") as fh:
        json.dump(results, fh, indent=2)
    print(f"\n[evaluate] Results saved to {output_path}")

    return results


def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Evaluate the D0XEDDEV scam-prediction model.")
    parser.add_argument(
        "--model",
        default=str(DEFAULT_MODEL_PATH),
        help="Path to model artifact (default: ml/models/model.joblib)",
    )
    parser.add_argument(
        "--dataset",
        default=None,
        help="Path to evaluation dataset (default: auto-ETL or sample_tokens.csv)",
    )
    parser.add_argument(
        "--output",
        default=str(DEFAULT_EVAL_PATH),
        help="Path to save JSON evaluation report (default: ml/models/evaluation.json)",
    )
    parser.add_argument(
        "--test-size",
        type=float,
        default=0.25,
        help="Fraction of dataset to use as test set (default: 0.25)",
    )
    return parser.parse_args()


if __name__ == "__main__":
    args = _parse_args()
    evaluate(
        model_path=args.model,
        dataset_path=args.dataset,
        output_path=args.output,
        test_size=args.test_size,
    )
