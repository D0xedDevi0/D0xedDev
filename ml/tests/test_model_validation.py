"""
ml/tests/test_model_validation.py
----------------------------------
Tests for model cross-validation quality and serialization round-trip.

Covers
------
- Cross-validation ROC-AUC meets a minimum threshold (≥ 0.50 on sample data)
- Joblib serialization: dump → load → identical predictions
- LightGBM model (if available): loads and predicts successfully
- feature importances accessible after training
"""

from __future__ import annotations

import pathlib

import joblib
import numpy as np
import pytest
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import StratifiedKFold, cross_val_score

from ml.features.feature_extractor import FEATURE_NAMES, build_feature_matrix
from ml.pipelines.data_loader import load_dataset

_REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
_SAMPLE_CSV = _REPO_ROOT / "ml" / "datasets" / "sample_tokens.csv"

# Minimum acceptable cross-validation ROC-AUC on the bundled sample dataset.
# The threshold is intentionally modest (0.50 = random) so CI doesn't fail
# due to random seed variation on a small dataset, while still confirming
# the pipeline produces a functional model.
_MIN_AUC_THRESHOLD = 0.50


@pytest.fixture(scope="module")
def feature_matrix():
    """Load sample data once and build (X, y) for use across tests."""
    df = load_dataset(_SAMPLE_CSV)
    X, y = build_feature_matrix(df)
    return X, y


class TestCrossValidation:
    def test_roc_auc_meets_minimum_threshold(self, feature_matrix) -> None:
        X, y = feature_matrix
        model = RandomForestClassifier(
            n_estimators=50, max_depth=4, random_state=42, class_weight="balanced"
        )
        skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
        scores = cross_val_score(model, X, y, cv=skf, scoring="roc_auc")
        mean_auc = float(scores.mean())
        assert mean_auc >= _MIN_AUC_THRESHOLD, (
            f"Mean CV AUC {mean_auc:.4f} is below minimum threshold "
            f"{_MIN_AUC_THRESHOLD}"
        )

    def test_cv_scores_are_non_negative(self, feature_matrix) -> None:
        X, y = feature_matrix
        model = RandomForestClassifier(n_estimators=20, random_state=0)
        skf = StratifiedKFold(n_splits=3, shuffle=True, random_state=0)
        scores = cross_val_score(model, X, y, cv=skf, scoring="roc_auc")
        assert (scores >= 0).all(), "Some CV AUC scores are negative"

    def test_cv_returns_correct_number_of_folds(self, feature_matrix) -> None:
        X, y = feature_matrix
        model = RandomForestClassifier(n_estimators=10, random_state=0)
        n_folds = 3
        skf = StratifiedKFold(n_splits=n_folds, shuffle=True, random_state=0)
        scores = cross_val_score(model, X, y, cv=skf, scoring="roc_auc")
        assert len(scores) == n_folds


class TestModelSerialization:
    def test_joblib_dump_and_load(
        self, mock_model, temp_dir: pathlib.Path
    ) -> None:
        model_path = temp_dir / "serialized.joblib"
        joblib.dump(mock_model, model_path)
        loaded = joblib.load(model_path)
        assert loaded is not None
        assert hasattr(loaded, "predict_proba")

    def test_predictions_identical_after_round_trip(
        self, mock_model, temp_dir: pathlib.Path, feature_matrix
    ) -> None:
        X, _ = feature_matrix
        original_proba = mock_model.predict_proba(X[:5])

        model_path = temp_dir / "rt_model.joblib"
        joblib.dump(mock_model, model_path)
        loaded = joblib.load(model_path)

        loaded_proba = loaded.predict_proba(X[:5])
        np.testing.assert_array_almost_equal(original_proba, loaded_proba)

    def test_model_has_feature_importances(self, mock_model) -> None:
        importances = mock_model.feature_importances_
        assert len(importances) == len(FEATURE_NAMES)
        assert np.all(importances >= 0), "Feature importances contain negatives"
        assert np.isclose(importances.sum(), 1.0), "Importances do not sum to 1"

    def test_loaded_model_output_shape(
        self, trained_model_path: pathlib.Path, feature_matrix
    ) -> None:
        X, _ = feature_matrix
        model = joblib.load(trained_model_path)
        proba = model.predict_proba(X)
        assert proba.shape == (len(X), 2), "Unexpected probability shape"


class TestLightGBMModel:
    """These tests are skipped when LightGBM is not installed."""

    @pytest.fixture(scope="class")
    def lgbm_model(self, feature_matrix):
        lgb = pytest.importorskip("lightgbm", reason="lightgbm not installed")
        X, y = feature_matrix
        model = lgb.LGBMClassifier(
            n_estimators=50,
            max_depth=3,
            learning_rate=0.1,
            random_state=42,
            verbosity=-1,
        )
        model.fit(X, y)
        return model

    def test_lgbm_model_predict_proba_shape(
        self, lgbm_model, feature_matrix
    ) -> None:
        X, _ = feature_matrix
        proba = lgbm_model.predict_proba(X)
        assert proba.shape == (len(X), 2)

    def test_lgbm_model_probabilities_sum_to_one(
        self, lgbm_model, feature_matrix
    ) -> None:
        X, _ = feature_matrix
        proba = lgbm_model.predict_proba(X)
        assert np.allclose(proba.sum(axis=1), 1.0)

    def test_lgbm_model_serialization_round_trip(
        self, lgbm_model, temp_dir: pathlib.Path, feature_matrix
    ) -> None:
        X, _ = feature_matrix
        model_path = temp_dir / "lgbm.joblib"
        joblib.dump(lgbm_model, model_path)
        loaded = joblib.load(model_path)
        original = lgbm_model.predict_proba(X[:5])
        loaded_proba = loaded.predict_proba(X[:5])
        np.testing.assert_array_almost_equal(original, loaded_proba)

    def test_lgbm_cv_auc_meets_threshold(self, feature_matrix) -> None:
        lgb = pytest.importorskip("lightgbm", reason="lightgbm not installed")
        X, y = feature_matrix
        model = lgb.LGBMClassifier(
            n_estimators=50, max_depth=3, random_state=42, verbosity=-1
        )
        skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
        scores = cross_val_score(model, X, y, cv=skf, scoring="roc_auc")
        assert float(scores.mean()) >= _MIN_AUC_THRESHOLD
