"""
data_loader.py
--------------
ETL pipeline that loads token training data from multiple sources and merges
them into a clean Pandas DataFrame ready for the ML pipeline.

Sources
-------
1. ``skills/scam-detector/data/known-scam-patterns.json`` → ``tradeHistory[]``
2. ``skills/trading-engine/data/positions.json`` → ``closedPositions[]``
3. CSV fallback: ``ml/datasets/sample_tokens.csv``

Output columns
--------------
token_address, deployer_address, initial_liquidity_eth,
safety_score, risk_flag_count, has_mint_function, has_pause_function,
top_holder_pct, holder_count, contract_verified,
pnl_eth, hold_duration_minutes, exit_reason,
is_scam  (label: 1 if pnl < -30% OR exit_reason == 'rug_detected', else 0)

Usage::

    from ml.pipelines.data_loader import load_dataset

    df = load_dataset()                                     # auto ETL
    df = load_dataset("ml/datasets/sample_tokens.csv")     # explicit CSV
"""

from __future__ import annotations

import json
import pathlib
from typing import Any

import pandas as pd

# Repo root is three levels up from this file:
#   ml/pipelines/data_loader.py → ml/ → repo root
REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
DATASETS_DIR = pathlib.Path(__file__).resolve().parents[1] / "datasets"

_SCAM_PATTERNS_PATH = (
    REPO_ROOT / "skills" / "scam-detector" / "data" / "known-scam-patterns.json"
)
_POSITIONS_PATH = (
    REPO_ROOT / "skills" / "trading-engine" / "data" / "positions.json"
)

# Columns expected in the final merged DataFrame
_EXPECTED_COLS: list[str] = [
    "token_address",
    "deployer_address",
    "initial_liquidity_eth",
    "safety_score",
    "risk_flag_count",
    "has_mint_function",
    "has_pause_function",
    "top_holder_pct",
    "holder_count",
    "contract_verified",
    "pnl_eth",
    "hold_duration_minutes",
    "exit_reason",
    "is_scam",
]


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------


def _safe_float(value: Any, default: float = 0.0) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def _safe_int(value: Any, default: int = 0) -> int:
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


def _label_is_scam(pnl_eth: float, initial_liquidity_eth: float, exit_reason: str) -> int:
    """Derive the ``is_scam`` label from trade outcome data.

    A trade is labelled as a scam (1) when:
    - P&L is less than -30 % of the initial liquidity invested, OR
    - ``exit_reason`` is ``'rug_detected'``.
    """
    if exit_reason == "rug_detected":
        return 1
    if initial_liquidity_eth > 0:
        pnl_pct = pnl_eth / initial_liquidity_eth
        if pnl_pct < -0.30:
            return 1
    elif pnl_eth < -0.01:
        # No reference amount — treat any meaningful loss as scam signal
        return 1
    return 0


def _load_trade_history() -> list[dict]:
    """Load trade history records from known-scam-patterns.json."""
    if not _SCAM_PATTERNS_PATH.exists():
        return []
    try:
        with _SCAM_PATTERNS_PATH.open() as fh:
            data = json.load(fh)
        records = data.get("tradeHistory", [])
        if not isinstance(records, list):
            return []
        return records
    except (json.JSONDecodeError, OSError):
        return []


def _load_closed_positions() -> list[dict]:
    """Load closed positions from positions.json."""
    if not _POSITIONS_PATH.exists():
        return []
    try:
        with _POSITIONS_PATH.open() as fh:
            data = json.load(fh)
        positions = data.get("closedPositions", [])
        if not isinstance(positions, list):
            return []
        return positions
    except (json.JSONDecodeError, OSError):
        return []


def _normalise_record(raw: dict) -> dict:
    """Normalise a raw trade / position record into the standard schema."""
    initial_liq = _safe_float(raw.get("initial_liquidity_eth") or raw.get("initialLiquidity"))
    pnl = _safe_float(raw.get("pnl_eth") or raw.get("pnlEth") or raw.get("pnl"))
    exit_reason = str(raw.get("exit_reason") or raw.get("exitReason") or "")
    return {
        "token_address": str(raw.get("token_address") or raw.get("tokenAddress") or ""),
        "deployer_address": str(raw.get("deployer_address") or raw.get("deployerAddress") or ""),
        "initial_liquidity_eth": initial_liq,
        "safety_score": _safe_float(raw.get("safety_score") or raw.get("safetyScore"), 50.0),
        "risk_flag_count": _safe_int(raw.get("risk_flag_count") or raw.get("riskFlagCount")),
        "has_mint_function": int(bool(raw.get("has_mint_function") or raw.get("hasMintFunction"))),
        "has_pause_function": int(bool(raw.get("has_pause_function") or raw.get("hasPauseFunction"))),
        "top_holder_pct": _safe_float(raw.get("top_holder_pct") or raw.get("topHolderPct")),
        "holder_count": _safe_int(raw.get("holder_count") or raw.get("holderCount"), 1),
        "contract_verified": int(bool(raw.get("contract_verified") or raw.get("contractVerified"))),
        "pnl_eth": pnl,
        "hold_duration_minutes": _safe_int(
            raw.get("hold_duration_minutes") or raw.get("holdDurationMinutes")
        ),
        "exit_reason": exit_reason,
        "is_scam": _label_is_scam(pnl, initial_liq, exit_reason),
    }


def _build_from_json_sources() -> pd.DataFrame | None:
    """Attempt to build a DataFrame from live JSON trade-history sources.

    Returns *None* if no records are found in either source file.
    """
    trade_history = _load_trade_history()
    closed_positions = _load_closed_positions()
    all_records = trade_history + closed_positions

    if not all_records:
        return None

    rows = [_normalise_record(r) for r in all_records]
    df = pd.DataFrame(rows, columns=_EXPECTED_COLS)
    print(
        f"[data_loader] ETL: {len(trade_history)} trade-history + "
        f"{len(closed_positions)} closed-position records → {len(df)} rows"
    )
    return df


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------


def load_dataset(path: str | pathlib.Path | None = None) -> pd.DataFrame:
    """Load a training dataset and return a clean Pandas DataFrame.

    Parameters
    ----------
    path:
        Explicit path to a ``.csv`` or ``.json`` file.  When *None*, the
        function first tries to build a dataset from the live JSON trade-history
        sources; if those are empty it falls back to the bundled
        ``ml/datasets/sample_tokens.csv``.

    Returns
    -------
    pd.DataFrame
        Cleaned token records with columns in ``_EXPECTED_COLS`` order.
        For CSV/JSON files that use the *old* schema (``label`` column instead
        of ``is_scam``), the column is renamed automatically.

    Raises
    ------
    FileNotFoundError
        If an explicit *path* is given but the file does not exist.
    ValueError
        If an explicit *path* has an unsupported file extension.
    """
    if path is not None:
        path = pathlib.Path(path)
        if not path.exists():
            raise FileNotFoundError(f"Dataset not found: {path}")

        suffix = path.suffix.lower()
        if suffix == ".csv":
            df = pd.read_csv(path)
        elif suffix == ".json":
            with path.open() as fh:
                records = json.load(fh)
            # Accept both a plain list and a dict with a "data" key
            if isinstance(records, dict):
                records = records.get("data", records.get("records", []))
            df = pd.DataFrame(records)
        else:
            raise ValueError(f"Unsupported file format '{suffix}'. Use .csv or .json.")

        # Back-compat: rename legacy 'label' column to 'is_scam'
        if "label" in df.columns and "is_scam" not in df.columns:
            df = df.rename(columns={"label": "is_scam"})

        print(f"[data_loader] Loaded {len(df)} rows from {path}")
        return df

    # --- Auto mode: try live JSON sources first, then fall back to sample CSV ---
    df = _build_from_json_sources()
    if df is not None and len(df) > 0:
        return df

    fallback = DATASETS_DIR / "sample_tokens.csv"
    print(f"[data_loader] No live trade history found — using fallback dataset: {fallback}")
    df = pd.read_csv(fallback)
    if "label" in df.columns and "is_scam" not in df.columns:
        df = df.rename(columns={"label": "is_scam"})
    print(f"[data_loader] Loaded {len(df)} rows from {fallback}")
    return df
