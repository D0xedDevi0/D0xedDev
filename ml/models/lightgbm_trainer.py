"""
ml/models/lightgbm_trainer.py
------------------------------
LightGBM-based scam-prediction model trainer with hyperparameter tuning via
cross-validation and optional MLflow experiment tracking.

The trained model is serialised to ``ml/models/lgbm_model.joblib`` by default.
The inference servers in ``ml/server.py`` and ``ml/inference/predict.py`` prefer
this artifact over the baseline ``model.joblib`` when it exists.

Usage::

    # From the repo root:
    python -m ml.models.lightgbm_trainer

    # Custom dataset / output path:
    python -m ml.models.lightgbm_trainer --dataset ml/datasets/sample_tokens.csv
    python -m ml.models.lightgbm_trainer --output ml/models/lgbm_model.joblib

    # Skip cross-validation tuning (faster):
    python -m ml.models.lightgbm_trainer --cv-folds 0

Dependencies
------------
lightgbm>=4.0.0  (``pip install lightgbm``)
mlflow>=2.10.0   (optional, for experiment tracking)

Raises
------
ImportError  if lightgbm is not installed.
"""

from __future__ import annotations

import argparse
import pathlib
import warnings
from typing import Any

import joblib
import numpy as np
from sklearn.metrics import (
    classification_report,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split

from ml.pipelines.data_loader import load_dataset
from ml.pipelines.feature_builder import build_features

warnings.filterwarnings("ignore")

MODELS_DIR = pathlib.Path(__file__).resolve().parents[1] / "models"
DEFAULT_LGBM_MODEL_PATH = MODELS_DIR / "lgbm_model.joblib"

# Hyperparameter search grid for cross-validation tuning
_HYPERPARAM_GRID: list[dict[str, Any]] = [
    {"n_estimators": 200, "max_depth": 4, "learning_rate": 0.1, "num_leaves": 31},
    {"n_estimators": 300, "max_depth": 5, "learning_rate": 0.05, "num_leaves": 50},
    {"n_estimators": 150, "max_depth": 3, "learning_rate": 0.15, "num_leaves": 20},
]


def _build_lgbm_model(params: dict[str, Any], random_state: int):
    """Instantiate a LGBMClassifier with the given hyperparameters.

    Parameters
    ----------
    params:
        Dictionary of LightGBM hyperparameters.
    random_state:
        Random seed for reproducibility.

    Returns
    -------
    lgb.LGBMClassifier
    """
    try:
        import lightgbm as lgb  # type: ignore
    except ImportError as exc:
        raise ImportError(
            "LightGBM is not installed. "
            "Run: pip install lightgbm  or  pip install -r ml/requirements.txt"
        ) from exc

    return lgb.LGBMClassifier(
        n_estimators=params.get("n_estimators", 200),
        max_depth=params.get("max_depth", 4),
        learning_rate=params.get("learning_rate", 0.1),
        num_leaves=params.get("num_leaves", 31),
        class_weight="balanced",
        random_state=random_state,
        verbosity=-1,
    )


def tune_hyperparameters(
    X: np.ndarray,
    y: np.ndarray,
    cv_folds: int = 5,
    random_state: int = 42,
) -> tuple[dict[str, Any], float]:
    """Select the best hyperparameters from ``_HYPERPARAM_GRID`` via stratified CV.

    Parameters
    ----------
    X:
        Feature matrix of shape (n_samples, n_features).
    y:
        Label vector of shape (n_samples,).
    cv_folds:
        Number of stratified K-Fold splits.  Set to 0 to skip tuning and
        return the first parameter set in the grid.
    random_state:
        Reproducibility seed.

    Returns
    -------
    best_params : dict
        Hyperparameter dictionary with the highest mean CV ROC-AUC.
    best_auc : float
        Mean ROC-AUC of the best parameter set.
    """
    if cv_folds < 2 or len(X) < cv_folds * 2:
        print("[lgbm_trainer] Skipping hyperparameter tuning — using default params.")
        return _HYPERPARAM_GRID[0], 0.0

    skf = StratifiedKFold(n_splits=cv_folds, shuffle=True, random_state=random_state)
    best_params: dict[str, Any] = _HYPERPARAM_GRID[0]
    best_auc: float = -1.0

    for params in _HYPERPARAM_GRID:
        model = _build_lgbm_model(params, random_state)
        scores = cross_val_score(model, X, y, cv=skf, scoring="roc_auc")
        mean_auc = float(scores.mean())
        print(
            f"[lgbm_trainer]   params={params}  "
            f"mean_AUC={mean_auc:.4f} ± {scores.std():.4f}"
        )
        if mean_auc > best_auc:
            best_auc = mean_auc
            best_params = params

    print(
        f"[lgbm_trainer] Best params: {best_params}  "
        f"(CV AUC={best_auc:.4f})"
    )
    return best_params, best_auc


def train_lightgbm(
    dataset_path: str | pathlib.Path | None = None,
    output_path: str | pathlib.Path = DEFAULT_LGBM_MODEL_PATH,
    test_size: float = 0.25,
    random_state: int = 42,
    cv_folds: int = 5,
) -> dict[str, Any]:
    """Train a LightGBM scam-prediction classifier and save the artifact.

    Steps
    -----
    1. Load dataset (CSV/JSON or auto-ETL fallback).
    2. Build feature matrix via feature_builder.
    3. Hyperparameter tuning via stratified CV on ``_HYPERPARAM_GRID``.
    4. Train/test split and final model fit.
    5. Evaluate: ROC-AUC, precision, recall, classification report.
    6. Persist model artifact with joblib.
    7. Log experiment to MLflow (if mlflow is installed).

    Parameters
    ----------
    dataset_path:
        Path to CSV or JSON dataset.  *None* triggers auto-ETL mode which
        first tries live JSON sources then falls back to the bundled
        ``ml/datasets/sample_tokens.csv``.
    output_path:
        Destination for the serialised model artifact.
    test_size:
        Fraction held out for evaluation.
    random_state:
        Reproducibility seed.
    cv_folds:
        K-Fold splits for hyperparameter tuning.  Set to 0 to skip tuning.

    Returns
    -------
    dict
        Training results containing keys: ``model``, ``model_name``,
        ``auc``, ``precision``, ``recall``, ``best_params``,
        ``output_path``.
    """
    # --- 1. Load ---
    df = load_dataset(dataset_path)

    # --- 2. Features ---
    X, y, feature_names = build_features(df, train=True)
    unique, counts = np.unique(y, return_counts=True)
    y_dist = dict(zip(unique.tolist(), counts.tolist()))
    print(f"[lgbm_trainer] Feature matrix: {X.shape}  labels: {y_dist}")

    # --- 3. Hyperparameter tuning ---
    print(f"[lgbm_trainer] Starting {cv_folds}-fold hyperparameter search ...")
    best_params, cv_auc = tune_hyperparameters(X, y, cv_folds, random_state)

    # --- 4. Split + fit ---
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=test_size, random_state=random_state, stratify=y
    )
    print(
        f"[lgbm_trainer] Train rows: {len(X_train)}  "
        f"Test rows: {len(X_test)}"
    )

    model = _build_lgbm_model(best_params, random_state)
    model_name = type(model).__name__
    print(f"[lgbm_trainer] Fitting {model_name} ...")
    model.fit(X_train, y_train)

    # --- 5. Evaluate ---
    y_prob = model.predict_proba(X_test)[:, 1]
    y_pred = (y_prob >= 0.5).astype(int)

    if len(np.unique(y_test)) < 2:
        print("[lgbm_trainer] WARNING: single class in test set — skipping AUC.")
        auc: float | None = None
    else:
        auc = float(roc_auc_score(y_test, y_prob))

    precision = float(precision_score(y_test, y_pred, zero_division=0))
    recall = float(recall_score(y_test, y_pred, zero_division=0))

    print("\n[lgbm_trainer] === Evaluation Results ===")
    if auc is not None:
        print(f"  AUC       : {auc:.4f}")
    else:
        print("  AUC       : N/A (single class in test)")
    print(f"  Precision : {precision:.4f}")
    print(f"  Recall    : {recall:.4f}")
    if cv_auc > 0:
        print(f"  CV AUC    : {cv_auc:.4f}")
    print(f"\n{classification_report(y_test, y_pred, zero_division=0)}")

    # --- 6. Save ---
    output_path = pathlib.Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, output_path)
    print(f"[lgbm_trainer] Model saved → {output_path}")

    # --- 7. MLflow (optional) ---
    try:
        import mlflow  # type: ignore

        mlflow.set_experiment("d0xeddev-scam-model-lgbm")
        with mlflow.start_run():
            mlflow.log_param("model_name", model_name)
            for k, v in best_params.items():
                mlflow.log_param(k, v)
            mlflow.log_param("test_size", test_size)
            mlflow.log_param("cv_folds", cv_folds)
            if auc is not None:
                mlflow.log_metric("auc", auc)
            mlflow.log_metric("precision", precision)
            mlflow.log_metric("recall", recall)
            if cv_auc > 0:
                mlflow.log_metric("cv_auc", cv_auc)
            mlflow.sklearn.log_model(model, "lgbm_model")
            print("[lgbm_trainer] MLflow run logged.")
    except ImportError:
        print("[lgbm_trainer] MLflow not installed — skipping experiment tracking.")

    return {
        "model": model,
        "model_name": model_name,
        "auc": auc,
        "precision": precision,
        "recall": recall,
        "cv_auc": cv_auc,
        "best_params": best_params,
        "output_path": str(output_path),
    }


def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Train a LightGBM scam-prediction model for D0XEDDEV."
    )
    parser.add_argument(
        "--dataset",
        default=None,
        help="Path to dataset CSV/JSON (default: ml/datasets/sample_tokens.csv)",
    )
    parser.add_argument(
        "--output",
        default=str(DEFAULT_LGBM_MODEL_PATH),
        help="Path to save the model artifact (default: ml/models/lgbm_model.joblib)",
    )
    parser.add_argument(
        "--test-size",
        type=float,
        default=0.25,
        help="Holdout fraction for evaluation (default: 0.25)",
    )
    parser.add_argument(
        "--cv-folds",
        type=int,
        default=5,
        help="K-Fold splits for hyperparameter tuning (default: 5; 0 to disable)",
    )
    return parser.parse_args()


if __name__ == "__main__":
    args = _parse_args()
    train_lightgbm(
        dataset_path=args.dataset,
        output_path=args.output,
        test_size=args.test_size,
        cv_folds=args.cv_folds,
    )
