# 🟦 D0XEDDEV — Phase 3: ML Scam Prediction

This module provides a Python-first machine-learning workspace for predicting
whether a Base-L2 token is a scam based on on-chain and market metrics.

The ML model is an **enhancement** to the existing rule-based scam detector,
not a replacement.  If the ML server is down, the scam detector continues
working using only rule-based scores.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                 TypeScript Scam Detector                     │
│   skills/scam-detector/scripts/onchain-analyzer.ts           │
│          ↓ rule-based safety score (always runs)            │
│          ↓ + ml/inference/ml_bridge.ts (optional, 2s timeout)│
└────────────────────────┬────────────────────────────────────┘
                         │ POST /predict
                         ▼
┌─────────────────────────────────────────────────────────────┐
│          ML Inference Server  (port 5050)                   │
│          ml/inference/predict.py                            │
│          python -m ml.inference.predict                     │
└────────────────────────┬────────────────────────────────────┘
                         │ loads
                         ▼
┌─────────────────────────────────────────────────────────────┐
│          ml/models/model.joblib                             │
│          RandomForest (or XGBoost) trained on:              │
│          • ml/datasets/sample_tokens.csv (baseline)         │
│          • skills/scam-detector/data/known-scam-patterns.json│
│          • skills/trading-engine/data/positions.json        │
└─────────────────────────────────────────────────────────────┘

Training / Retraining pipeline:
  ml/pipelines/data_loader.py   ← ETL from JSON + CSV sources
  ml/features/feature_extractor.py  ← feature engineering
  ml/pipelines/feature_builder.py   ← wraps feature_extractor
  ml/pipelines/train.py         ← initial training
  ml/pipelines/retrain.py       ← scheduled retraining (2 AM daily)
  ml/pipelines/evaluate.py      ← evaluation + metrics JSON
```

---

## Directory Structure

```
ml/
├── data/
│   ├── basescan-tokens-YYYY-MM-DD.json  # Raw on-chain features (per run)
│   ├── labeled-tokens-YYYY-MM-DD.json   # Labeled features (per run)
│   └── training-samples.json            # Master deduplicated training set
├── datasets/
│   └── sample_tokens.csv          # ~100 synthetic training rows
├── features/
│   └── feature_extractor.py       # Feature engineering functions
├── inference/
│   ├── predict.py                 # Flask HTTP server (port 5050) + CLI scorer
│   └── ml_bridge.ts               # TypeScript bridge for scam detector
├── models/                        # Saved model artifacts (git-ignored)
│   ├── model.joblib               # Trained model
│   ├── evaluation.json            # Latest evaluation metrics
│   └── retrain_log.json           # History of retrain runs
├── notebooks/                     # Jupyter notebooks for exploration
├── pipelines/
│   ├── data_loader.py             # ETL: JSON + CSV → DataFrame
│   ├── feature_builder.py         # Wrapper around feature_extractor
│   ├── train.py                   # Initial training script
│   ├── evaluate.py                # Evaluation script
│   └── retrain.py                 # Automated retraining script
├── scripts/
│   ├── fetch-basescan-tokens.py   # Step 1: Fetch raw token data from Basescan
│   ├── label-tokens.py            # Step 2: Apply heuristic scam labels
│   ├── run-data-pipeline.py       # Orchestrator: runs steps 1–3 (+ optional retrain)
│   ├── evaluate-model.ts          # TypeScript model evaluation helper
│   ├── prepare-training-data.ts   # TypeScript training data preparation
│   └── train-model.ts             # TypeScript model training helper
├── requirements.txt
└── README.md
```

---

## Setup

### 1. Install Python dependencies

```bash
pip install -r ml/requirements.txt
```

### 2. Train the initial model

```bash
# From repo root:
python -m ml.pipelines.train
```

The script loads `ml/datasets/sample_tokens.csv`, builds features, trains a
RandomForest classifier, prints AUC/precision/recall, and saves the model to
`ml/models/model.joblib`.

### 3. Evaluate the model

```bash
python -m ml.pipelines.evaluate
# Saves detailed metrics to ml/models/evaluation.json
```

### 4. Start the ML inference server

```bash
# Starts Flask server on port 5050:
python -m ml.inference.predict

# Custom port:
ML_INFERENCE_PORT=5051 python -m ml.inference.predict
```

### 5. Score a single token (CLI mode)

```bash
python -m ml.inference.predict --json \
  '{"safety_score": 25, "initial_liquidity_eth": 0.05,
    "risk_flag_count": 5, "has_mint_function": true,
    "has_pause_function": false, "top_holder_pct": 85,
    "holder_count": 40, "contract_verified": false}'
```

---

## Feature Schema

| Column | Type | Description |
|---|---|---|
| `token_address` | str | Contract address |
| `deployer_address` | str | Deployer wallet |
| `initial_liquidity_eth` | float | ETH in liquidity pool at launch |
| `safety_score` | float | Rule-based safety score (0–100) |
| `risk_flag_count` | int | Number of risk flags raised |
| `has_mint_function` | int | 1 if contract can mint tokens |
| `has_pause_function` | int | 1 if contract has pause ability |
| `top_holder_pct` | float | % held by largest single wallet |
| `holder_count` | int | Total unique holders |
| `contract_verified` | int | 1 if source code verified on Basescan |
| `pnl_eth` | float | Realised P&L in ETH |
| `hold_duration_minutes` | int | Minutes the position was held |
| `exit_reason` | str | `rug_detected`, `stop_loss`, `take_profit`, etc. |
| `is_scam` | int | **Label: 1 = scam, 0 = legit** |

**Label derivation rule:** `is_scam = 1` when `pnl < -30%` of initial
liquidity OR `exit_reason == 'rug_detected'`.

---

## Engineered Features

| Feature | Formula |
|---|---|
| `liquidity_score` | `log(initial_liquidity_eth + 1) / log(51)`, capped at 1.0 |
| `holder_concentration_risk` | `top_holder_pct / 100` |
| `contract_trust_score` | `verified*0.5 + (1-mint)*0.25 + (1-pause)*0.25` |
| `flag_density` | `risk_flag_count / 10`, capped at 1.0 |
| `safety_normalized` | `safety_score / 100` |
| `holder_count_log` | `log(holder_count+1) / log(5001)` |

---

## TypeScript Bridge

```typescript
import { getMLPrediction } from './ml/inference/ml_bridge';

const mlResult = await getMLPrediction({
  safetyScore: 45,
  initialLiquidityEth: 0.1,
  riskFlagCount: 4,
  hasMintFunction: true,
  hasPauseFunction: false,
  topHolderPct: 72,
  holderCount: 85,
  contractVerified: false,
});

if (mlResult.available) {
  console.log(mlResult.isScamProbability);  // 0.0 – 1.0
  console.log(mlResult.prediction);          // 'safe' | 'suspicious' | 'scam'
}
// If mlResult.available === false, the rule-based score is used alone
```

The bridge has a **2-second timeout** and returns `{ available: false }` when
the ML server is unreachable — ensuring the scam detector always works.

---

## Automated Retraining

The retrain pipeline merges baseline CSV data with live trade history from the
JSON files, retrains the model, and only saves the new artifact if ROC-AUC
improves over the previous run.

```bash
# Manual run:
python -m ml.pipelines.retrain

# PM2 cron (already configured in ecosystem.config.js — 2 AM daily):
pm2 start ecosystem.config.js
```

**Retrain log** is saved to `ml/models/retrain_log.json` with full metrics for
every run.

**Recommended schedule:** Nightly at 2 AM (default PM2 cron).  Once the
dataset exceeds ~1 000 rows, consider switching to XGBoost by uncommenting the
`xgboost` line in `ml/requirements.txt`.

---

## Basescan Data Pipeline

The data pipeline fetches live ERC-20 token deployment data from Basescan,
applies heuristic scam labels, and merges the results into the master training
dataset — giving the ML model continuously improving real-world signal.

### How it works

```
Basescan API
    ↓  fetch-basescan-tokens.py
ml/data/basescan-tokens-YYYY-MM-DD.json   (raw features)
    ↓  label-tokens.py
ml/data/labeled-tokens-YYYY-MM-DD.json    (labeled features)
    ↓  append_to_master()
ml/data/training-samples.json             (master training set)
    ↓  (optional) ml.pipelines.retrain
ml/models/model.joblib                    (updated model)
```

### Running manually

```bash
# Full pipeline (fetch + label + merge):
python3 ml/scripts/run-data-pipeline.py

# Full pipeline + trigger immediate retrain:
python3 ml/scripts/run-data-pipeline.py --retrain

# Limit tokens fetched (useful for testing):
python3 ml/scripts/run-data-pipeline.py --max-tokens 50

# Skip the Basescan fetch — use a pre-downloaded file:
python3 ml/scripts/run-data-pipeline.py --raw-file ml/data/basescan-tokens-2024-01-15.json
```

### Running individual steps

```bash
# Step 1 only — fetch raw token data:
python3 ml/scripts/fetch-basescan-tokens.py
python3 ml/scripts/fetch-basescan-tokens.py --max-tokens 100

# Step 2 only — label a raw file:
python3 ml/scripts/label-tokens.py
python3 ml/scripts/label-tokens.py --input ml/data/basescan-tokens-2024-01-15.json
```

### Environment variables

| Variable | Required | Description |
|---|---|---|
| `BASESCAN_API_KEY` | **Yes** | Free API key from https://basescan.org/myapikey |

### Data file locations

| File | Description |
|---|---|
| `ml/data/basescan-tokens-YYYY-MM-DD.json` | Raw on-chain features per run |
| `ml/data/labeled-tokens-YYYY-MM-DD.json` | Labeled features per run |
| `ml/data/training-samples.json` | Master deduplicated training dataset |

### Heuristic labeling rules

Labels are **approximations for bootstrapping** — not ground truth.
The model treats them as probabilistic signals.

**`is_scam = 1`** (positive) when **any** of:
- `deployer_token_count >= 5` — serial token deployer (red flag)
- `holder_count < 10` — near-zero adoption after deployment
- `is_verified == 0` — source code not verified on Basescan
- `deployer_tx_count < 5` — fresh / throwaway wallet
- `total_supply >= 1e12` — trillion-token supply inflation trick

**`is_scam = 0`** (negative — legitimate) when **all** of:
- `deployer_token_count < 3` — not a serial deployer
- `is_verified == 1` — source code is verified
- `holder_count > 100` — meaningful holder adoption
- `deployer_tx_count > 50` — established wallet with history

**`is_scam = -1`** (uncertain) — everything else.
Uncertain samples are excluded from the training set.

### PM2 schedule

The pipeline runs daily at **1 AM** (before the 2 AM retrain cron):

```bash
pm2 start ecosystem.config.js  # starts ml-data-pipeline + ml-retrain + all other services
pm2 logs ml-data-pipeline       # tail pipeline logs
```

### Rate limiting

Basescan free tier allows **5 requests/second**.  The fetcher adds a 0.25 s
sleep between every API call (≤ 4 req/s) and backs off 10 s on HTTP 429
responses.  Do **not** remove the sleeps — Basescan will block your key.

---

## PM2 Deployment

```bash
# Start all services including ML inference:
pm2 start ecosystem.config.js

# Check inference server status:
pm2 logs devio-ml-inference

# Manual restart:
pm2 restart devio-ml-inference
```

In production the inference service answers on port **5050**, published by the
`d0xeddev-app-plane` container. The `ml/server.py` module itself defaults to
**5001** via `ML_MODEL_SERVER_PORT` and is only used when you run it by hand —
there is no 5001 listener in the deployed topology.

---

## Roadmap / TODOs

- [ ] Add honeypot simulation result as a binary feature
- [ ] Add contract similarity hash vs known-scam corpus
- [ ] Log metrics to MLflow / W&B for experiment tracking
- [ ] Replace hold-out split with stratified k-fold cross-validation
- [ ] Add SHAP explainability to inference response
- [ ] Upgrade to XGBoost once dataset exceeds ~10 k rows
- [ ] Add automated on-chain snapshot ingestion

---

Built with 🟦 by D0xedDev on Base L2
