# 🟦 D0XEDDEV — Phase 3: ML Scam Prediction

This module provides a Python-first machine-learning workspace for predicting
whether a Base-L2 token is a scam based on on-chain and market metrics.

---

## Directory Structure

```
ml/
├── datasets/          # Raw CSV / JSON token datasets
│   └── sample_tokens.csv
├── data/              # Intermediate / processed data (git-ignored)
├── features/          # Reusable feature-engineering utilities (future)
├── models/            # Saved model artifacts (git-ignored by default)
├── notebooks/         # Jupyter notebooks for exploration
├── pipelines/
│   ├── data_loader.py     # Load raw datasets into Pandas DataFrames
│   ├── feature_builder.py # Transform raw data into ML features
│   └── train.py           # Train and evaluate the baseline model
├── inference/
│   └── predict.py         # CLI: score a single token record
├── requirements.txt   # Python dependencies
└── README.md          # This file
```

---

## Quick Start

### 1. Install dependencies

```bash
cd ml
pip install -r requirements.txt
```

### 2. Prepare a dataset

The bundled sample dataset (`ml/datasets/sample_tokens.csv`) is enough to run
the pipeline end-to-end.  To train on real data:

1. Export token records from your data source (on-chain snapshot, Dune query,
   etc.) as a CSV with the same column schema as `sample_tokens.csv`.
2. Drop the file into `ml/datasets/`.

Required columns:

| Column | Type | Description |
|---|---|---|
| `token_address` | str | Contract address (not used as a feature) |
| `name` | str | Token name |
| `symbol` | str | Token ticker |
| `total_supply` | float | Total token supply |
| `holder_count` | int | Number of unique holders |
| `lp_locked` | int | 1 if LP is locked, 0 otherwise |
| `verified_contract` | int | 1 if contract source is verified |
| `age_days` | float | Days since token deployment |
| `price_usd` | float | Current price in USD |
| `market_cap_usd` | float | Market cap in USD |
| `tx_count_24h` | int | Transactions in last 24 h |
| `unique_buyers_24h` | int | Unique buyers in last 24 h |
| `unique_sellers_24h` | int | Unique sellers in last 24 h |
| `dev_wallet_pct` | float | Developer wallet holding % |
| `top10_holder_pct` | float | Top-10 holder combined % |
| `label` | int | **1 = scam**, **0 = legit** |

### 3. Train the model

```bash
# From the repo root:
python -m ml.pipelines.train

# Specify a custom dataset or output path:
python -m ml.pipelines.train \
    --dataset ml/datasets/my_tokens.csv \
    --output ml/models/my_model.joblib
```

The script prints AUC, precision, and recall, then saves the model to
`ml/models/model.joblib`.

### 4. Run inference on a single token

```bash
# From a JSON file:
python -m ml.inference.predict \
    --model ml/models/model.joblib \
    --input token.json

# From an inline JSON string:
python -m ml.inference.predict --json \
    '{"holder_count": 80, "lp_locked": 0, "age_days": 2,
      "total_supply": 5000000000, "verified_contract": 0,
      "price_usd": 0.000001, "market_cap_usd": 5000,
      "tx_count_24h": 800, "unique_buyers_24h": 120,
      "unique_sellers_24h": 5, "dev_wallet_pct": 60,
      "top10_holder_pct": 92}'
```

Example output:
```
scam_score: 0.9200  →  🚨 SCAM
```

---

## Roadmap / TODOs

- [ ] Integrate honeypot simulation results as a binary feature
- [ ] Add contract similarity hash vs known-scam corpus
- [ ] Add LP lock duration in blocks
- [ ] Log metrics to MLflow / W&B for experiment tracking
- [ ] Replace hold-out split with stratified k-fold cross-validation
- [ ] Add SHAP explainability output to inference CLI
- [ ] Upgrade to XGBoost once dataset exceeds ~10 k rows
- [ ] Add data pipeline for automated on-chain snapshot ingestion

---

Built with 🟦 by D0xedDev on Base L2
