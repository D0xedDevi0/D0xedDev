"""
feature_builder.py
------------------
Transform raw token records into a numeric feature matrix ready for ML training
or inference.

Usage:
    from ml.pipelines.feature_builder import build_features

    X, y = build_features(df)          # returns (feature DataFrame, label Series)
    X_inf = build_features(df, train=False)  # inference mode (no label required)
"""

import pandas as pd
import numpy as np


# ---------------------------------------------------------------------------
# Column groups – update these lists as your dataset evolves
# ---------------------------------------------------------------------------

# Numeric columns that are used as-is
_RAW_NUMERIC = [
    "total_supply",
    "holder_count",
    "lp_locked",         # binary flag: 1 = locked, 0 = not locked
    "verified_contract", # binary flag
    "age_days",
    "price_usd",
    "market_cap_usd",
    "tx_count_24h",
    "unique_buyers_24h",
    "unique_sellers_24h",
    "dev_wallet_pct",
    "top10_holder_pct",
]

# Target column
_LABEL_COL = "label"


def build_features(
    df: pd.DataFrame,
    train: bool = True,
) -> tuple[pd.DataFrame, pd.Series] | pd.DataFrame:
    """Build a feature DataFrame from raw token records.

    Parameters
    ----------
    df:
        Raw DataFrame as returned by ``data_loader.load_dataset``.
    train:
        When *True* (default), also extract and return the label column.
        Set to *False* during inference when labels are unavailable.

    Returns
    -------
    (X, y) when ``train=True``; just ``X`` when ``train=False``.

    Feature engineering steps
    -------------------------
    1. Raw numeric columns (pass-through after coercion to float).
    2. Derived ratio features (basic scam-signal heuristics).

    TODO: add on-chain features
    ----
    - Honeypot simulation result (0/1)
    - Contract similarity hash vs known-scam corpus
    - LP lock duration in blocks
    - Cross-chain bridge volume anomaly score
    - Social-media sentiment score
    """
    df = df.copy()

    # --- 1. Coerce raw numeric columns to float, fill missing with 0 ---
    # NOTE: Using 0 as a safe default avoids train-test skew that would arise
    # from computing the median separately on each inference batch.
    # TODO: fit a sklearn Pipeline (with SimpleImputer) on training data and
    #       persist it alongside the model for consistent imputation at inference.
    for col in _RAW_NUMERIC:
        if col not in df.columns:
            df[col] = 0.0
        df[col] = pd.to_numeric(df[col], errors="coerce")
        df[col] = df[col].fillna(0.0)

    # --- 2. Derived ratio features ---

    # Buyer/seller ratio: unusually high buy-pressure can signal wash trading
    df["buyer_seller_ratio"] = np.where(
        df["unique_sellers_24h"] > 0,
        df["unique_buyers_24h"] / df["unique_sellers_24h"],
        df["unique_buyers_24h"].astype(float),
    )

    # TX per holder in 24 h: very high values suggest bot activity
    df["tx_per_holder"] = np.where(
        df["holder_count"] > 0,
        df["tx_count_24h"] / df["holder_count"],
        0.0,
    )

    # Market cap per holder: micro-cap with tiny holder count is a red flag
    df["mcap_per_holder"] = np.where(
        df["holder_count"] > 0,
        df["market_cap_usd"] / df["holder_count"],
        0.0,
    )

    # Concentration risk: high dev + top-10 combined holding
    df["concentration_risk"] = df["dev_wallet_pct"] + df["top10_holder_pct"]

    # TODO: log-transform large numeric columns (total_supply, market_cap_usd)
    #       once the distribution is better understood from a larger dataset.

    feature_cols = _RAW_NUMERIC + [
        "buyer_seller_ratio",
        "tx_per_holder",
        "mcap_per_holder",
        "concentration_risk",
    ]

    X = df[feature_cols].reset_index(drop=True)

    if not train:
        return X

    # Extract labels
    if _LABEL_COL not in df.columns:
        raise ValueError(
            f"Label column '{_LABEL_COL}' not found. "
            "Pass train=False for inference."
        )
    y = df[_LABEL_COL].astype(int).reset_index(drop=True)
    return X, y
