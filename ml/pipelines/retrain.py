"""
ml/pipelines/retrain.py
-----------------------
Automated retraining pipeline for the D0XEDDEV scam-detection model.

Steps
-----
1. Load latest trade history from JSON files (via data_loader ETL).
2. Merge with existing CSV baseline dataset.
3. Retrain a RandomForest model on the combined data.
4. Evaluate on a holdout set.
5. **Only save** the new model if ROC-AUC improves over the previous run.
6. Log retrain results to ``ml/models/retrain_log.json``.

Usage::

    python -m ml.pipelines.retrain
    python -m ml.pipelines.retrain --baseline ml/datasets/sample_tokens.csv
"""

from __future__ import annotations

import argparse
import json
import pathlib
import warnings
from datetime import datetime, timezone

import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    classification_report,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split

from ml.pipelines.data_loader import load_dataset
from ml.pipelines.feature_builder import build_features

warnings.filterwarnings("ignore")

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
MODELS_DIR = REPO_ROOT / "ml" / "models"
DATASETS_DIR = REPO_ROOT / "ml" / "datasets"
DEFAULT_MODEL_PATH = MODELS_DIR / "model.joblib"
RETRAIN_LOG_PATH = MODELS_DIR / "retrain_log.json"


def _load_retrain_log() -> list[dict]:
    """Load the existing retrain log or return an empty list."""
    if not RETRAIN_LOG_PATH.exists():
        return []
    try:
        with RETRAIN_LOG_PATH.open() as fh:
            data = json.load(fh)
        return data if isinstance(data, list) else []
    except (json.JSONDecodeError, OSError):
        return []


def _save_retrain_log(log: list[dict]) -> None:
    RETRAIN_LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    with RETRAIN_LOG_PATH.open("w") as fh:
        json.dump(log, fh, indent=2)


def _previous_best_auc(log: list[dict]) -> float:
    """Return the best ROC-AUC from previous successful retrain runs."""
    saved_entries = [e for e in log if e.get("model_saved")]
    if not saved_entries:
        return 0.0
    return max(e.get("roc_auc", 0.0) or 0.0 for e in saved_entries)


def combine_datasets(baseline_path: pathlib.Path | str | None = None) -> "pd.DataFrame":  # noqa: F821
    """Combine live trade-history ETL data with the baseline CSV dataset.

    Parameters
    ----------
    baseline_path:
        Explicit path to the baseline CSV.  Defaults to
        ``ml/datasets/sample_tokens.csv``.

    Returns
    -------
    pd.DataFrame
        Merged DataFrame with the standard feature schema.
    """
    import pandas as pd  # noqa: PLC0415

    if baseline_path is None:
        baseline_path = DATASETS_DIR / "sample_tokens.csv"
    baseline_path = pathlib.Path(baseline_path)

    frames = []

    # Load baseline CSV
    if baseline_path.exists():
        base_df = load_dataset(baseline_path)
        frames.append(base_df)
        print(f"[retrain] Baseline dataset : {len(base_df)} rows from {baseline_path.name}")

    # Load live ETL data (trade history + positions JSON)
    live_df = load_dataset()  # auto-ETL mode
    # Only include live ETL rows (auto-ETL skips CSV when sources are empty)
    if len(live_df) > 0 and (not baseline_path.exists() or not live_df.equals(load_dataset(baseline_path))):
        # Avoid double-counting the baseline when auto mode fell back to it
        from_json = (
            (REPO_ROOT / "skills" / "scam-detector" / "data" / "known-scam-patterns.json").exists()
            or (REPO_ROOT / "skills" / "trading-engine" / "data" / "positions.json").exists()
        )
        if from_json:
            frames.append(live_df)
            print(f"[retrain] Live ETL data    : {len(live_df)} rows")

    if not frames:
        raise RuntimeError("No training data found. Provide a baseline CSV or trade-history JSON.")

    combined = pd.concat(frames, ignore_index=True).drop_duplicates(subset=["token_address"])
    print(f"[retrain] Combined dataset : {len(combined)} rows")
    return combined


def retrain_model(
    baseline_path: str | pathlib.Path | None = None,
    output_path: str | pathlib.Path = DEFAULT_MODEL_PATH,
    test_size: float = 0.2,
    random_state: int = 42,
) -> None:
    """Run the full retrain pipeline.

    The new model is persisted only when its ROC-AUC exceeds the best
    previously logged score.  Results are always appended to
    ``ml/models/retrain_log.json``.

    Parameters
    ----------
    baseline_path:
        Path to the baseline CSV dataset.
    output_path:
        Where to save the new model artifact if metrics improve.
    test_size:
        Holdout fraction for evaluation.
    random_state:
        Reproducibility seed.
    """
    import pandas as pd  # noqa: PLC0415

    print(f"[retrain] Starting retrain at {datetime.now(timezone.utc).isoformat()}")
    log = _load_retrain_log()
    previous_best = _previous_best_auc(log)
    print(f"[retrain] Previous best ROC-AUC: {previous_best:.4f}")

    # --- 1. Load data ---
    df = combine_datasets(baseline_path)
    X, y, feature_names = build_features(df, train=True)
    y_series = pd.Series(y)
    print(f"[retrain] Feature matrix: {X.shape}, labels: {y_series.value_counts().to_dict()}")

    # --- 2. Split ---
    try:
        X_train, X_test, y_train, y_test = train_test_split(
            X, y, test_size=test_size, random_state=random_state, stratify=y
        )
    except ValueError:
        X_train, X_test, y_train, y_test = train_test_split(
            X, y, test_size=test_size, random_state=random_state
        )

    # --- 3. Fit ---
    # Priority: LightGBM > XGBoost > RandomForest
    try:
        import lightgbm as lgb  # type: ignore  # noqa: PLC0415

        model = lgb.LGBMClassifier(
            n_estimators=200,
            max_depth=4,
            learning_rate=0.1,
            num_leaves=31,
            class_weight="balanced",
            random_state=random_state,
            verbosity=-1,
        )
        model_name = "LGBMClassifier"
    except ImportError:
        try:
            from xgboost import XGBClassifier  # type: ignore  # noqa: PLC0415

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

    print(f"[retrain] Fitting {model_name} ...")
    model.fit(X_train, y_train)

    # --- 4. Evaluate ---
    y_prob = model.predict_proba(X_test)[:, 1]
    y_pred = (y_prob >= 0.5).astype(int)

    has_both_classes = len(np.unique(y_test)) >= 2
    auc = float(roc_auc_score(y_test, y_prob)) if has_both_classes else None
    precision = float(precision_score(y_test, y_pred, zero_division=0))
    recall = float(recall_score(y_test, y_pred, zero_division=0))
    accuracy = float(model.score(X_test, y_test))

    print("\n[retrain] === Evaluation Results ===")
    if auc is not None:
        print(f"  ROC-AUC  : {auc:.4f}")
    else:
        print("  ROC-AUC  : N/A (single class in test set)")
    print(f"  Accuracy : {accuracy:.2%}")
    print(f"  Precision: {precision:.4f}")
    print(f"  Recall   : {recall:.4f}")
    print(f"\n{classification_report(y_test, y_pred, zero_division=0)}")

    # --- 5. Conditional save ---
    output_path = pathlib.Path(output_path)
    model_saved = False
    save_reason = ""

    if auc is None:
        # Edge case: only one class in test — save anyway on first run
        if previous_best == 0.0:
            model_saved = True
            save_reason = "first run (no AUC comparison possible)"
        else:
            save_reason = "skipped — AUC unavailable (single class in test set)"
    elif auc > previous_best:
        model_saved = True
        save_reason = f"improved AUC {previous_best:.4f} → {auc:.4f}"
    else:
        save_reason = f"skipped — AUC {auc:.4f} did not exceed previous best {previous_best:.4f}"

    if model_saved:
        output_path.parent.mkdir(parents=True, exist_ok=True)
        joblib.dump(model, output_path)
        print(f"[retrain] ✅ Model saved to {output_path} ({save_reason})")
    else:
        print(f"[retrain] ⏭  Model NOT saved: {save_reason}")

    # --- 6. Log ---
    entry: dict = {
        "retrained_at": datetime.now(timezone.utc).isoformat(),
        "model_name": model_name,
        "n_samples": int(len(df)),
        "n_train": int(len(X_train)),
        "n_test": int(len(X_test)),
        "roc_auc": auc,
        "accuracy": accuracy,
        "precision": precision,
        "recall": recall,
        "model_saved": model_saved,
        "save_reason": save_reason,
        "output_path": str(output_path) if model_saved else None,
    }
    log.append(entry)
    _save_retrain_log(log)
    print(f"[retrain] Log updated: {RETRAIN_LOG_PATH}")
    print(f"[retrain] Completed at {datetime.now(timezone.utc).isoformat()}")


def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Retrain the D0XEDDEV scam-prediction model.")
    parser.add_argument(
        "--baseline",
        default=None,
        help="Path to baseline dataset CSV (default: ml/datasets/sample_tokens.csv)",
    )
    parser.add_argument(
        "--output",
        default=str(DEFAULT_MODEL_PATH),
        help="Path to save the model artifact if metrics improve (default: ml/models/model.joblib)",
    )
    return parser.parse_args()


if __name__ == "__main__":
    args = _parse_args()
    retrain_model(baseline_path=args.baseline, output_path=args.output)
