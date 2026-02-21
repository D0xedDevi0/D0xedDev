"""
ml/pipelines/retrain.py
-----------------------
ML Model Retraining Pipeline

Combines:
  1. Original baseline dataset (ml/datasets/sample_tokens.csv)
  2. Generated dataset from trading history (ml/datasets/generated_training_data.csv)

The generated dataset uses a different feature schema (pool_age_blocks,
initial_liquidity, volume_1h, safety_score) produced by the trading engine,
while the baseline uses holder/contract metrics.  This pipeline trains a
dedicated model on the **union** of both datasets using only the features
common to both (falling back to 0 for any missing columns).

Runs nightly to improve scam detection accuracy.

Usage:
    python -m ml.pipelines.retrain
    python -m ml.pipelines.retrain --baseline ml/datasets/sample_tokens.csv
"""

import argparse
import os
import pathlib
import subprocess
import warnings
from datetime import datetime

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import classification_report, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

warnings.filterwarnings("ignore")

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
DATA_DIR = REPO_ROOT / "ml" / "datasets"
MODEL_DIR = REPO_ROOT / "ml" / "models"

# Approximate number of Base L2 blocks per day at ~2 seconds/block
_BLOCKS_PER_DAY = 43_200

# Features expected from the generated trading-history dataset
_RETRAIN_FEATURES = ["pool_age_blocks", "initial_liquidity", "volume_1h", "safety_score"]


def _map_baseline_to_retrain_features(df: pd.DataFrame) -> pd.DataFrame:
    """Map baseline dataset columns to the retrain feature schema.

    The baseline CSV (sample_tokens.csv) uses a different column layout than
    the trading-engine generated data.  We approximate the retrain features
    from the closest available columns so all rows can be combined into one
    training set.

    Mapping used:
        pool_age_blocks  ← age_days * 43200  (≈ blocks per day on Base at 2 s/block)
        initial_liquidity ← market_cap_usd   (rough proxy)
        volume_1h        ← tx_count_24h / 24 (rough hourly proxy)
        safety_score     ← 1 if lp_locked & verified_contract, else 0
    """
    out = pd.DataFrame()
    out["pool_age_blocks"] = pd.to_numeric(df.get("age_days", 0), errors="coerce").fillna(0) * _BLOCKS_PER_DAY
    out["initial_liquidity"] = pd.to_numeric(df.get("market_cap_usd", 0), errors="coerce").fillna(0)
    out["volume_1h"] = pd.to_numeric(df.get("tx_count_24h", 0), errors="coerce").fillna(0) / 24.0
    lp = pd.to_numeric(df.get("lp_locked", 0), errors="coerce").fillna(0)
    vc = pd.to_numeric(df.get("verified_contract", 0), errors="coerce").fillna(0)
    out["safety_score"] = ((lp > 0) & (vc > 0)).astype(float)
    out["label"] = pd.to_numeric(df["label"], errors="coerce").fillna(0).astype(int)
    return out


def combine_datasets(baseline_path: pathlib.Path | str | None = None) -> pd.DataFrame:
    """Combine baseline + generated datasets into one DataFrame."""
    if baseline_path is None:
        baseline_path = DATA_DIR / "sample_tokens.csv"
    baseline_path = pathlib.Path(baseline_path)

    if not baseline_path.exists():
        raise FileNotFoundError(f"Baseline dataset not found: {baseline_path}")

    baseline_raw = pd.read_csv(baseline_path)
    baseline = _map_baseline_to_retrain_features(baseline_raw)
    print(f"[retrain] Baseline  : {len(baseline)} rows from {baseline_path.name}")

    generated_path = DATA_DIR / "generated_training_data.csv"
    if generated_path.exists():
        generated_raw = pd.read_csv(generated_path)
        # Normalise label column: 'scam' → 1, 'legitimate' → 0
        if generated_raw["label"].dtype == object:
            generated_raw["label"] = (generated_raw["label"] == "scam").astype(int)
        generated = generated_raw[_RETRAIN_FEATURES + ["label"]].copy()
        for col in _RETRAIN_FEATURES:
            generated[col] = pd.to_numeric(generated[col], errors="coerce").fillna(0)
        combined = pd.concat([baseline, generated], ignore_index=True)
        print(
            f"[retrain] Generated : {len(generated)} rows from {generated_path.name}\n"
            f"[retrain] Combined  : {len(combined)} total samples"
        )
    else:
        combined = baseline
        print(f"[retrain] No generated data found — using baseline only ({len(baseline)} samples)")

    return combined


def retrain_model(
    data: pd.DataFrame,
    output_dir: pathlib.Path | str = MODEL_DIR,
    test_size: float = 0.2,
    random_state: int = 42,
) -> float:
    """Retrain model with combined dataset.

    Returns
    -------
    float
        Test-set accuracy.
    """
    output_dir = pathlib.Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    X = data[_RETRAIN_FEATURES].values
    y = data["label"].astype(int).values

    # Scale features
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    # Train/test split — skip stratify when a class has only 1 sample
    try:
        X_train, X_test, y_train, y_test = train_test_split(
            X_scaled, y, test_size=test_size, random_state=random_state, stratify=y
        )
    except ValueError:
        X_train, X_test, y_train, y_test = train_test_split(
            X_scaled, y, test_size=test_size, random_state=random_state
        )

    # Fit model
    model = RandomForestClassifier(n_estimators=100, max_depth=10, random_state=random_state)
    model.fit(X_train, y_train)

    # Evaluate
    accuracy = float(model.score(X_test, y_test))
    y_prob = model.predict_proba(X_test)[:, 1]
    y_pred = (y_prob >= 0.5).astype(int)

    if len(np.unique(y_test)) >= 2:
        auc = roc_auc_score(y_test, y_prob)
        precision = precision_score(y_test, y_pred, zero_division=0)
        recall = recall_score(y_test, y_pred, zero_division=0)
        print(f"\n[retrain] === Evaluation Results ===")
        print(f"  Accuracy : {accuracy:.2%}")
        print(f"  AUC      : {auc:.4f}")
        print(f"  Precision: {precision:.4f}")
        print(f"  Recall   : {recall:.4f}")
        print(f"\n{classification_report(y_test, y_pred, zero_division=0)}")
    else:
        print(f"\n[retrain] Accuracy: {accuracy:.2%} (single class in test set — AUC skipped)")

    # Persist timestamped artifacts
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    model_filename = f"scam_model_{timestamp}.pkl"
    scaler_filename = f"scaler_{timestamp}.pkl"
    model_path = output_dir / model_filename
    scaler_path = output_dir / scaler_filename

    joblib.dump(model, model_path)
    joblib.dump(scaler, scaler_path)
    print(f"[retrain] Model  saved: {model_path}")
    print(f"[retrain] Scaler saved: {scaler_path}")

    # Update 'latest' symlinks (platform-safe: remove then re-create)
    latest_model = output_dir / "scam_model_latest.pkl"
    latest_scaler = output_dir / "scaler_latest.pkl"
    for link, target in ((latest_model, model_filename), (latest_scaler, scaler_filename)):
        if link.exists() or link.is_symlink():
            link.unlink()
        link.symlink_to(target)
    print(f"[retrain] Symlinks updated → scam_model_latest.pkl, scaler_latest.pkl")

    return accuracy


def main(baseline_path: str | None = None) -> None:
    """Run full retrain pipeline."""
    print(f"[retrain] Starting at {datetime.now()}")
    combined_data = combine_datasets(baseline_path)
    accuracy = retrain_model(combined_data)
    print(f"[retrain] Completed at {datetime.now()}, Accuracy: {accuracy:.2%}")


def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Retrain the D0XEDDEV scam-prediction model.")
    parser.add_argument(
        "--baseline",
        default=None,
        help="Path to baseline dataset CSV (default: ml/datasets/sample_tokens.csv)",
    )
    return parser.parse_args()


if __name__ == "__main__":
    args = _parse_args()
    main(baseline_path=args.baseline)
