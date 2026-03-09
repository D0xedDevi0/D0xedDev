"""
ml/tests/conftest.py
--------------------
Shared pytest fixtures for the D0XEDDEV ML pipeline test suite.

Fixtures
--------
sample_df           — DataFrame loaded from ml/datasets/sample_tokens.csv
sample_record       — Single raw token feature dict
mock_model          — Trained RandomForestClassifier on sample data
trained_model_path  — Path to a model artifact saved in a tmp directory
temp_dir            — pathlib.Path pointing to a fresh temporary directory
"""

from __future__ import annotations

import pathlib
import tempfile

import joblib
import numpy as np  # noqa: F401
import pandas as pd
import pytest
from sklearn.ensemble import RandomForestClassifier

# Repo root and sample dataset path
_REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
_SAMPLE_CSV = _REPO_ROOT / "ml" / "datasets" / "sample_tokens.csv"


@pytest.fixture(scope="session")
def sample_df() -> pd.DataFrame:
    """Return the bundled sample_tokens.csv as a DataFrame."""
    return pd.read_csv(_SAMPLE_CSV)


@pytest.fixture
def sample_record() -> dict:
    """Return a single raw token feature dict with realistic values."""
    return {
        "token_address": "0xdeadbeef00000000000000000000000000000001",
        "deployer_address": "0xcafe000000000000000000000000000000000001",
        "initial_liquidity_eth": 2.5,
        "safety_score": 72,
        "risk_flag_count": 1,
        "has_mint_function": 0,
        "has_pause_function": 0,
        "top_holder_pct": 30.0,
        "holder_count": 500,
        "contract_verified": 1,
        "pnl_eth": 0.3,
        "hold_duration_minutes": 120,
        "exit_reason": "take_profit",
        "is_scam": 0,
    }


@pytest.fixture
def scam_record() -> dict:
    """Return a single raw token feature dict representing a scam token."""
    return {
        "token_address": "0xdeadbeef00000000000000000000000000000002",
        "deployer_address": "0xcafe000000000000000000000000000000000002",
        "initial_liquidity_eth": 0.1,
        "safety_score": 5,
        "risk_flag_count": 8,
        "has_mint_function": 1,
        "has_pause_function": 1,
        "top_holder_pct": 95.0,
        "holder_count": 3,
        "contract_verified": 0,
        "pnl_eth": -1.5,
        "hold_duration_minutes": 2,
        "exit_reason": "rug_detected",
        "is_scam": 1,
    }


@pytest.fixture
def temp_dir() -> pathlib.Path:
    """Return a fresh temporary directory for the duration of the test."""
    with tempfile.TemporaryDirectory() as tmp:
        yield pathlib.Path(tmp)


@pytest.fixture
def mock_model(sample_df: pd.DataFrame):
    """Return a minimal trained RandomForestClassifier on sample data."""
    from ml.features.feature_extractor import FEATURE_NAMES, build_feature_matrix  # noqa: F401

    X, y = build_feature_matrix(sample_df)
    clf = RandomForestClassifier(n_estimators=10, max_depth=3, random_state=0)
    clf.fit(X, y)
    return clf


@pytest.fixture
def trained_model_path(mock_model, temp_dir: pathlib.Path) -> pathlib.Path:
    """Persist *mock_model* to a temp file and return its path."""
    model_path = temp_dir / "model.joblib"
    joblib.dump(mock_model, model_path)
    return model_path


@pytest.fixture
def minimal_df() -> pd.DataFrame:
    """Return a minimal 6-row DataFrame (3 scam, 3 legit) for fast tests."""
    rows = [
        {
            "token_address": f"0x{i:040x}",
            "deployer_address": f"0x{i:040x}",
            "initial_liquidity_eth": float(i),
            "safety_score": 10.0 * i,
            "risk_flag_count": max(0, 5 - i),
            "has_mint_function": i % 2,
            "has_pause_function": i % 2,
            "top_holder_pct": 20.0 * i,
            "holder_count": 50 * i + 1,
            "contract_verified": i % 2,
            "pnl_eth": -1.0 if i < 3 else 0.5,
            "hold_duration_minutes": 10 * i + 1,
            "exit_reason": "rug_detected" if i < 3 else "take_profit",
            "is_scam": 1 if i < 3 else 0,
        }
        for i in range(6)
    ]
    return pd.DataFrame(rows)
