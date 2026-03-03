"""
ml/features/feature_extractor.py
---------------------------------
Feature engineering module for the D0XEDDEV scam-detection ML pipeline.

Takes raw token data (on-chain + trading metrics) and produces a normalized
feature vector suitable for the RandomForest / XGBoost classifier.

Usage::

    from ml.features.feature_extractor import extract_features, build_feature_matrix

    row = {
        "safety_score": 72,
        "initial_liquidity_eth": 1.5,
        "risk_flag_count": 2,
        "has_mint_function": False,
        "has_pause_function": False,
        "top_holder_pct": 35.0,
        "holder_count": 800,
        "contract_verified": True,
    }
    features = extract_features(row)
    # → {"liquidity_score": 0.57, "holder_concentration_risk": 0.35, ...}
"""

from __future__ import annotations

import math
from typing import Any

import numpy as np
import pandas as pd

# Feature names in deterministic order (must match the order returned by
# extract_features and used in build_feature_matrix).
FEATURE_NAMES: list[str] = [
    "liquidity_score",
    "holder_concentration_risk",
    "contract_trust_score",
    "flag_density",
    "safety_normalized",
    "holder_count_log",
]

# Normalisation constant: log(max_holder_count + 1) = log(5001)
_LOG_MAX_HOLDERS = math.log(5001)


def extract_features(row: dict[str, Any]) -> dict[str, float]:
    """Extract engineered features from a raw token data dict.

    Parameters
    ----------
    row:
        Dictionary with raw token fields.  Missing fields default to safe
        fallback values (0 / False) so the function is tolerant of partial
        records coming from the inference bridge.

    Returns
    -------
    dict[str, float]
        Engineered feature dict with keys matching ``FEATURE_NAMES``.

    Feature definitions
    -------------------
    liquidity_score
        ``log(initial_liquidity_eth + 1)`` normalised to [0, 1] using a
        practical upper bound of log(51) (≈ 50 ETH max initial liquidity).
    holder_concentration_risk
        ``top_holder_pct / 100`` — high values indicate concentrated supply.
    contract_trust_score
        Composite trust signal:
        ``(contract_verified * 0.5)
          + ((1 - has_mint_function) * 0.25)
          + ((1 - has_pause_function) * 0.25)``
        Ranges from 0.0 (untrustworthy) to 1.0 (fully trusted).
    flag_density
        ``risk_flag_count / 10``, capped at 1.0.
    safety_normalized
        ``safety_score / 100``.
    holder_count_log
        ``log(holder_count + 1) / log(5001)`` — normalised holder count.
    """
    initial_liquidity_eth = float(row.get("initial_liquidity_eth", 0) or 0)
    top_holder_pct = float(row.get("top_holder_pct", 0) or 0)
    contract_verified = int(bool(row.get("contract_verified", False)))
    has_mint_function = int(bool(row.get("has_mint_function", False)))
    has_pause_function = int(bool(row.get("has_pause_function", False)))
    risk_flag_count = float(row.get("risk_flag_count", 0) or 0)
    safety_score = float(row.get("safety_score", 50) or 50)
    holder_count = float(row.get("holder_count", 1) or 1)

    # --- liquidity_score ---
    # Practical upper bound: log(50 + 1) ≈ 3.932
    _log_max_liq = math.log(51)
    raw_liq = math.log(initial_liquidity_eth + 1)
    liquidity_score = min(raw_liq / _log_max_liq, 1.0)

    # --- holder_concentration_risk ---
    holder_concentration_risk = min(top_holder_pct / 100.0, 1.0)

    # --- contract_trust_score ---
    contract_trust_score = (
        contract_verified * 0.5
        + (1 - has_mint_function) * 0.25
        + (1 - has_pause_function) * 0.25
    )

    # --- flag_density ---
    flag_density = min(risk_flag_count / 10.0, 1.0)

    # --- safety_normalized ---
    safety_normalized = min(safety_score / 100.0, 1.0)

    # --- holder_count_log ---
    holder_count_log = math.log(holder_count + 1) / _LOG_MAX_HOLDERS

    return {
        "liquidity_score": round(liquidity_score, 6),
        "holder_concentration_risk": round(holder_concentration_risk, 6),
        "contract_trust_score": round(contract_trust_score, 6),
        "flag_density": round(flag_density, 6),
        "safety_normalized": round(safety_normalized, 6),
        "holder_count_log": round(holder_count_log, 6),
    }


def build_feature_matrix(
    df: pd.DataFrame,
) -> tuple[np.ndarray, np.ndarray]:
    """Build (X, y) feature matrix and label vector from a raw DataFrame.

    Parameters
    ----------
    df:
        Raw DataFrame as returned by ``data_loader.load_dataset``.
        Must contain an ``is_scam`` column (0 = legit, 1 = scam).

    Returns
    -------
    X : np.ndarray of shape (n_samples, n_features)
        Feature matrix with columns in ``FEATURE_NAMES`` order.
    y : np.ndarray of shape (n_samples,)
        Integer label array (0 / 1).

    Raises
    ------
    ValueError
        If ``is_scam`` label column is absent from *df*.
    """
    if "is_scam" not in df.columns:
        raise ValueError(
            "Label column 'is_scam' not found in DataFrame. "
            "Ensure the dataset includes 'is_scam' (1=scam, 0=legit)."
        )

    feature_rows = [extract_features(row) for row in df.to_dict(orient="records")]
    X = np.array([[r[f] for f in FEATURE_NAMES] for r in feature_rows], dtype=float)
    y = df["is_scam"].astype(int).values
    return X, y
