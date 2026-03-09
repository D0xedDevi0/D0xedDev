"""
ml/tests/test_training.py
--------------------------
Tests for ml.pipelines.train — end-to-end training pipeline.

Covers
------
- train(): loads data, trains model, saves artifact
- Saved model can be loaded and produces valid predictions
- Cross-validation optional (cv_folds=0 skips)
- Small dataset warning path (skip CV)
- Output path parent directories are created automatically
"""

from __future__ import annotations

import pathlib

import joblib
import numpy as np
import pytest  # noqa: F401

from ml.pipelines.train import train


class TestTrainPipeline:
    def test_train_saves_model_artifact(self, temp_dir: pathlib.Path) -> None:
        """train() must create a joblib model file at the specified output path."""
        output_path = temp_dir / "model.joblib"
        train(
            dataset_path=None,  # uses sample CSV fallback
            output_path=output_path,
            test_size=0.25,
            cv_folds=0,
        )
        assert output_path.exists(), "Model artifact was not created"

    def test_saved_model_is_loadable(self, temp_dir: pathlib.Path) -> None:
        output_path = temp_dir / "model.joblib"
        train(dataset_path=None, output_path=output_path, cv_folds=0)
        model = joblib.load(output_path)
        assert hasattr(model, "predict_proba"), "Loaded model lacks predict_proba"

    def test_saved_model_predicts_probabilities(self, temp_dir: pathlib.Path) -> None:
        output_path = temp_dir / "model.joblib"
        train(dataset_path=None, output_path=output_path, cv_folds=0)
        model = joblib.load(output_path)
        # Feed a 6-feature row (matching FEATURE_NAMES order)
        X = np.array([[0.5, 0.3, 0.75, 0.1, 0.6, 0.4]])
        proba = model.predict_proba(X)
        assert proba.shape == (1, 2), "Expected (1, 2) probability array"
        assert np.isclose(proba.sum(axis=1), 1.0).all()

    def test_train_creates_parent_directories(self, temp_dir: pathlib.Path) -> None:
        nested = temp_dir / "subdir" / "nested" / "model.joblib"
        train(dataset_path=None, output_path=nested, cv_folds=0)
        assert nested.exists()

    def test_train_with_explicit_csv(
        self, temp_dir: pathlib.Path
    ) -> None:
        """train() accepts an explicit dataset path."""
        _REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
        csv_path = _REPO_ROOT / "ml" / "datasets" / "sample_tokens.csv"
        output_path = temp_dir / "model_explicit.joblib"
        train(dataset_path=csv_path, output_path=output_path, cv_folds=0)
        assert output_path.exists()

    def test_cv_skipped_on_small_dataset(
        self, minimal_df, temp_dir: pathlib.Path, capsys
    ) -> None:
        """When cv_folds * 2 > n_samples, CV is skipped gracefully."""
        import tempfile  # noqa: F401
        import pandas as pd  # noqa: F401

        csv_path = temp_dir / "small.csv"
        minimal_df.to_csv(csv_path, index=False)
        output_path = temp_dir / "small_model.joblib"
        # 6 rows, 100-fold → should skip CV
        train(dataset_path=csv_path, output_path=output_path, cv_folds=100)
        captured = capsys.readouterr()
        assert "Skipping cross-validation" in captured.out

    def test_train_with_cv_produces_model(self, temp_dir: pathlib.Path) -> None:
        """Running with cv_folds=3 still produces a saved model."""
        output_path = temp_dir / "cv_model.joblib"
        train(dataset_path=None, output_path=output_path, cv_folds=3)
        assert output_path.exists()
