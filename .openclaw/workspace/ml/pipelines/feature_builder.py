"""
feature_builder.py
------------------
Wrapper around ``ml.features.feature_extractor`` used by the training and
retraining pipelines.

Usage::

    from ml.pipelines.feature_builder import build_features

    X, y, feature_names = build_features(df)              # training mode
    X, feature_names    = build_features(df, train=False)  # inference mode
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from ml.features.feature_extractor import (
    FEATURE_NAMES,
    build_feature_matrix,
    extract_features,
)


def build_features(
    df: pd.DataFrame,
    train: bool = True,
) -> tuple[np.ndarray, np.ndarray, list[str]] | tuple[np.ndarray, list[str]]:
    """Build a numeric feature matrix from raw token records.

    Parameters
    ----------
    df:
        Raw DataFrame as returned by ``data_loader.load_dataset``.
    train:
        When *True* (default), the ``is_scam`` label column is extracted and
        returned alongside the feature matrix.  Set to *False* during
        inference when labels are not available.

    Returns
    -------
    When ``train=True``:
        ``(X, y, feature_names)`` — feature matrix, label array, column names.
    When ``train=False``:
        ``(X, feature_names)`` — feature matrix and column names only.

    Notes
    -----
    Feature engineering is fully delegated to
    ``ml.features.feature_extractor.extract_features``.  See that module for
    the exact feature definitions and normalisation formulas.
    """
    if train:
        X, y = build_feature_matrix(df)
        return X, y, FEATURE_NAMES

    # Inference mode — no labels required
    feature_rows = [extract_features(row) for row in df.to_dict(orient="records")]
    X = np.array([[r[f] for f in FEATURE_NAMES] for r in feature_rows], dtype=float)
    return X, FEATURE_NAMES
