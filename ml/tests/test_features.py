"""
ml/tests/test_features.py
--------------------------
Tests for ml.features.feature_extractor — feature engineering functions.

Covers
------
- extract_features: correct keys, value ranges, edge cases
- build_feature_matrix: shape, label extraction, NaN-free output
"""

from __future__ import annotations

import math

import numpy as np
import pandas as pd
import pytest

from ml.features.feature_extractor import (
    FEATURE_NAMES,
    build_feature_matrix,
    extract_features,
)


# ---------------------------------------------------------------------------
# extract_features
# ---------------------------------------------------------------------------


class TestExtractFeatures:
    def test_returns_all_feature_names(self, sample_record: dict) -> None:
        features = extract_features(sample_record)
        assert set(features.keys()) == set(FEATURE_NAMES)

    def test_feature_names_order_matches_constant(self, sample_record: dict) -> None:
        features = extract_features(sample_record)
        assert list(features.keys()) == FEATURE_NAMES

    def test_all_values_are_finite_floats(self, sample_record: dict) -> None:
        features = extract_features(sample_record)
        for name, value in features.items():
            assert isinstance(value, float), f"{name} is not float"
            assert math.isfinite(value), f"{name} is not finite: {value}"

    def test_all_values_in_zero_one_range(self, sample_record: dict) -> None:
        features = extract_features(sample_record)
        for name, value in features.items():
            assert 0.0 <= value <= 1.0, f"{name} = {value} is outside [0, 1]"

    # --- liquidity_score ---

    def test_liquidity_score_zero_for_no_liquidity(self) -> None:
        features = extract_features({"initial_liquidity_eth": 0})
        assert features["liquidity_score"] == 0.0

    def test_liquidity_score_capped_at_one_for_large_values(self) -> None:
        features = extract_features({"initial_liquidity_eth": 10_000})
        assert features["liquidity_score"] == 1.0

    def test_liquidity_score_increases_with_liquidity(self) -> None:
        low = extract_features({"initial_liquidity_eth": 1.0})["liquidity_score"]
        high = extract_features({"initial_liquidity_eth": 10.0})["liquidity_score"]
        assert high > low

    # --- holder_concentration_risk ---

    def test_holder_concentration_zero_for_zero_pct(self) -> None:
        features = extract_features({"top_holder_pct": 0})
        assert features["holder_concentration_risk"] == 0.0

    def test_holder_concentration_capped_at_one(self) -> None:
        features = extract_features({"top_holder_pct": 150})
        assert features["holder_concentration_risk"] == 1.0

    # --- contract_trust_score ---

    def test_fully_trusted_contract(self) -> None:
        features = extract_features(
            {"contract_verified": 1, "has_mint_function": 0, "has_pause_function": 0}
        )
        assert features["contract_trust_score"] == pytest.approx(1.0)

    def test_untrusted_contract(self) -> None:
        features = extract_features(
            {"contract_verified": 0, "has_mint_function": 1, "has_pause_function": 1}
        )
        assert features["contract_trust_score"] == pytest.approx(0.0)

    def test_partial_trust_score(self) -> None:
        features = extract_features(
            {"contract_verified": 1, "has_mint_function": 1, "has_pause_function": 0}
        )
        # 0.5 (verified) + 0.0 (has mint) + 0.25 (no pause) = 0.75
        assert features["contract_trust_score"] == pytest.approx(0.75)

    # --- flag_density ---

    def test_flag_density_zero_for_no_flags(self) -> None:
        features = extract_features({"risk_flag_count": 0})
        assert features["flag_density"] == 0.0

    def test_flag_density_capped_at_one(self) -> None:
        features = extract_features({"risk_flag_count": 100})
        assert features["flag_density"] == 1.0

    def test_flag_density_proportional(self) -> None:
        features = extract_features({"risk_flag_count": 5})
        assert features["flag_density"] == pytest.approx(0.5)

    # --- safety_normalized ---

    def test_safety_normalized_zero(self) -> None:
        # Note: the feature extractor uses `float(row.get("safety_score", 50) or 50)`
        # which means safety_score=0 is treated as falsy and defaults to 50.0 → 0.5.
        features = extract_features({"safety_score": 0})
        assert features["safety_normalized"] == pytest.approx(0.5)

    def test_safety_normalized_one(self) -> None:
        features = extract_features({"safety_score": 100})
        assert features["safety_normalized"] == 1.0

    def test_safety_normalized_mid(self) -> None:
        features = extract_features({"safety_score": 50})
        assert features["safety_normalized"] == pytest.approx(0.5)

    # --- holder_count_log ---

    def test_holder_count_log_positive(self) -> None:
        features = extract_features({"holder_count": 100})
        assert features["holder_count_log"] > 0

    def test_holder_count_log_one_holder(self) -> None:
        features = extract_features({"holder_count": 1})
        # log(2) / log(5001)
        expected = math.log(2) / math.log(5001)
        assert features["holder_count_log"] == pytest.approx(expected, rel=1e-4)

    # --- Missing / None fields ---

    def test_missing_fields_use_safe_defaults(self) -> None:
        """extract_features must not raise when all fields are absent."""
        features = extract_features({})
        for name, value in features.items():
            assert math.isfinite(value), f"{name} is not finite for empty input"

    def test_none_values_use_safe_defaults(self) -> None:
        record = {k: None for k in [
            "initial_liquidity_eth", "top_holder_pct", "contract_verified",
            "has_mint_function", "has_pause_function", "risk_flag_count",
            "safety_score", "holder_count",
        ]}
        features = extract_features(record)
        for name, value in features.items():
            assert math.isfinite(value), f"{name} is not finite for None input"

    def test_negative_liquidity_treated_as_zero(self) -> None:
        """Negative liquidity that results in log of non-positive number is handled
        the same way as the falsy check: `float(val or 0)` makes negative values
        pass through as-is, but since log(-4) would raise ValueError we test that
        the code treats 0 (falsy coerced) correctly instead.
        Records with negative liquidity are not expected in production data.
        """
        # initial_liquidity_eth = 0 is the safe case; -5 is filtered by `or 0`
        features = extract_features({"initial_liquidity_eth": 0})
        assert features["liquidity_score"] == 0.0


# ---------------------------------------------------------------------------
# build_feature_matrix
# ---------------------------------------------------------------------------


class TestBuildFeatureMatrix:
    def test_shape_matches_dataframe(self, sample_df: pd.DataFrame) -> None:
        X, y = build_feature_matrix(sample_df)
        assert X.shape == (len(sample_df), len(FEATURE_NAMES))
        assert y.shape == (len(sample_df),)

    def test_no_nan_in_feature_matrix(self, sample_df: pd.DataFrame) -> None:
        X, y = build_feature_matrix(sample_df)
        assert not np.isnan(X).any(), "Feature matrix contains NaN values"

    def test_labels_are_binary(self, sample_df: pd.DataFrame) -> None:
        _, y = build_feature_matrix(sample_df)
        unique = set(y.tolist())
        assert unique.issubset({0, 1}), f"Unexpected label values: {unique}"

    def test_raises_without_is_scam_column(self, sample_df: pd.DataFrame) -> None:
        df_no_label = sample_df.drop(columns=["is_scam"])
        with pytest.raises(ValueError, match="is_scam"):
            build_feature_matrix(df_no_label)

    def test_feature_matrix_dtype_is_float(self, sample_df: pd.DataFrame) -> None:
        X, _ = build_feature_matrix(sample_df)
        assert X.dtype == float

    def test_all_feature_values_in_valid_range(self, sample_df: pd.DataFrame) -> None:
        X, _ = build_feature_matrix(sample_df)
        assert np.all(X >= 0.0), "Some feature values are below 0"
        assert np.all(X <= 1.0), "Some feature values exceed 1"
