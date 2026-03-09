"""
ml/tests/test_data_pipeline.py
-------------------------------
Tests for ml.pipelines.data_loader — ETL, loading, and label derivation.

Covers
------
- load_dataset: CSV loading, column presence, label derivation
- _label_is_scam: label logic for rug-pulls and large losses
- _normalise_record: field mapping and safe type coercion
- Edge cases: missing JSON sources, corrupted CSV, unsupported extensions
"""

from __future__ import annotations

import json
import pathlib

import pandas as pd
import pytest

from ml.pipelines.data_loader import (
    _EXPECTED_COLS,
    _label_is_scam,
    _normalise_record,
    _safe_float,
    _safe_int,
    load_dataset,
)

# Repo root and sample dataset path
_REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
_SAMPLE_CSV = _REPO_ROOT / "ml" / "datasets" / "sample_tokens.csv"


# ---------------------------------------------------------------------------
# _label_is_scam
# ---------------------------------------------------------------------------


class TestLabelIsScam:
    def test_rug_detected_is_always_scam(self) -> None:
        assert _label_is_scam(0.0, 10.0, "rug_detected") == 1

    def test_rug_detected_overrides_positive_pnl(self) -> None:
        assert _label_is_scam(5.0, 10.0, "rug_detected") == 1

    def test_large_loss_is_scam(self) -> None:
        # -50% of initial liquidity
        assert _label_is_scam(-5.0, 10.0, "stop_loss") == 1

    def test_small_loss_is_legit(self) -> None:
        # -10% of initial liquidity (below -30% threshold)
        assert _label_is_scam(-1.0, 10.0, "stop_loss") == 0

    def test_take_profit_is_legit(self) -> None:
        assert _label_is_scam(1.0, 5.0, "take_profit") == 0

    def test_zero_initial_liquidity_with_meaningful_loss(self) -> None:
        # No reference amount — any loss > 0.01 treated as scam signal
        assert _label_is_scam(-0.1, 0.0, "manual") == 1

    def test_zero_initial_liquidity_with_tiny_loss(self) -> None:
        assert _label_is_scam(-0.005, 0.0, "manual") == 0

    def test_exactly_at_threshold_is_legit(self) -> None:
        # -30% exactly → 0 (boundary is exclusive)
        assert _label_is_scam(-3.0, 10.0, "stop_loss") == 0

    def test_just_above_threshold_is_scam(self) -> None:
        # -30.01%
        assert _label_is_scam(-3.001, 10.0, "stop_loss") == 1


# ---------------------------------------------------------------------------
# _safe_float / _safe_int
# ---------------------------------------------------------------------------


class TestSafeCoercion:
    def test_safe_float_numeric_string(self) -> None:
        assert _safe_float("3.14") == pytest.approx(3.14)

    def test_safe_float_returns_default_on_invalid(self) -> None:
        assert _safe_float("not_a_number", default=0.5) == 0.5

    def test_safe_float_handles_none(self) -> None:
        assert _safe_float(None, default=1.0) == 1.0

    def test_safe_int_numeric_string(self) -> None:
        assert _safe_int("42") == 42

    def test_safe_int_returns_default_on_invalid(self) -> None:
        assert _safe_int("abc", default=7) == 7

    def test_safe_int_handles_none(self) -> None:
        assert _safe_int(None, default=3) == 3


# ---------------------------------------------------------------------------
# _normalise_record
# ---------------------------------------------------------------------------


class TestNormaliseRecord:
    def test_snake_case_keys_mapped_correctly(self) -> None:
        raw = {
            "token_address": "0xABCD",
            "deployer_address": "0xDEF0",
            "initial_liquidity_eth": "2.5",
            "safety_score": "80",
            "risk_flag_count": "2",
            "has_mint_function": False,
            "has_pause_function": False,
            "top_holder_pct": "40.0",
            "holder_count": "300",
            "contract_verified": True,
            "pnl_eth": "0.5",
            "hold_duration_minutes": "60",
            "exit_reason": "take_profit",
        }
        norm = _normalise_record(raw)
        assert norm["token_address"] == "0xABCD"
        assert norm["initial_liquidity_eth"] == pytest.approx(2.5)
        assert norm["safety_score"] == pytest.approx(80.0)
        assert norm["is_scam"] == 0

    def test_camel_case_keys_mapped_correctly(self) -> None:
        raw = {
            "tokenAddress": "0x1111",
            "deployerAddress": "0x2222",
            "initialLiquidity": "1.0",
            "safetyScore": "20",
            "riskFlagCount": "5",
            "hasMintFunction": True,
            "hasPauseFunction": True,
            "topHolderPct": "90.0",
            "holderCount": "10",
            "contractVerified": False,
            "pnlEth": "-0.5",
            "holdDurationMinutes": "5",
            "exitReason": "rug_detected",
        }
        norm = _normalise_record(raw)
        assert norm["token_address"] == "0x1111"
        assert norm["has_mint_function"] == 1
        assert norm["is_scam"] == 1

    def test_empty_record_uses_safe_defaults(self) -> None:
        norm = _normalise_record({})
        assert set(norm.keys()) == set(_EXPECTED_COLS)
        assert isinstance(norm["is_scam"], int)


# ---------------------------------------------------------------------------
# load_dataset
# ---------------------------------------------------------------------------


class TestLoadDataset:
    def test_loads_sample_csv(self) -> None:
        df = load_dataset(_SAMPLE_CSV)
        assert isinstance(df, pd.DataFrame)
        assert len(df) > 0

    def test_sample_csv_has_expected_columns(self) -> None:
        df = load_dataset(_SAMPLE_CSV)
        for col in _EXPECTED_COLS:
            assert col in df.columns, f"Missing column: {col}"

    def test_no_nan_in_is_scam_column(self) -> None:
        df = load_dataset(_SAMPLE_CSV)
        assert df["is_scam"].notna().all()

    def test_is_scam_column_is_binary(self) -> None:
        df = load_dataset(_SAMPLE_CSV)
        unique = set(df["is_scam"].unique().tolist())
        assert unique.issubset({0, 1}), f"Unexpected is_scam values: {unique}"

    def test_raises_on_missing_file(self, temp_dir: pathlib.Path) -> None:
        with pytest.raises(FileNotFoundError):
            load_dataset(temp_dir / "nonexistent.csv")

    def test_raises_on_unsupported_extension(self, temp_dir: pathlib.Path) -> None:
        txt_path = temp_dir / "data.txt"
        txt_path.write_text("dummy")
        with pytest.raises(ValueError, match="Unsupported file format"):
            load_dataset(txt_path)

    def test_loads_json_file(self, temp_dir: pathlib.Path) -> None:
        records = [
            {
                "token_address": "0xAAA",
                "deployer_address": "0xBBB",
                "initial_liquidity_eth": 1.0,
                "safety_score": 60,
                "risk_flag_count": 2,
                "has_mint_function": 0,
                "has_pause_function": 0,
                "top_holder_pct": 25.0,
                "holder_count": 100,
                "contract_verified": 1,
                "pnl_eth": 0.2,
                "hold_duration_minutes": 30,
                "exit_reason": "take_profit",
                "is_scam": 0,
            }
        ]
        json_path = temp_dir / "tokens.json"
        json_path.write_text(json.dumps(records))
        df = load_dataset(json_path)
        assert len(df) == 1
        assert df.iloc[0]["token_address"] == "0xAAA"

    def test_renames_label_column_to_is_scam(self, temp_dir: pathlib.Path) -> None:
        df_legacy = pd.read_csv(_SAMPLE_CSV)
        # Simulate a legacy file with 'label' instead of 'is_scam'
        df_legacy = df_legacy.rename(columns={"is_scam": "label"})
        csv_path = temp_dir / "legacy.csv"
        df_legacy.to_csv(csv_path, index=False)
        df_loaded = load_dataset(csv_path)
        assert "is_scam" in df_loaded.columns

    def test_auto_mode_falls_back_to_sample_csv(self) -> None:
        """Auto mode (path=None) without live JSON sources falls back to sample CSV."""
        df = load_dataset(None)
        assert isinstance(df, pd.DataFrame)
        assert len(df) > 0
        assert "is_scam" in df.columns
