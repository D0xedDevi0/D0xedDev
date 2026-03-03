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

## PM2 Deployment

```bash
# Start all services including ML inference:
pm2 start ecosystem.config.js

# Check inference server status:
pm2 logs devio-ml-inference

# Manual restart:
pm2 restart devio-ml-inference
```

The inference server runs on port **5050**.  The main ML server (`ml-server`)
runs on port **5001** and serves the legacy `ml/server.py` endpoints.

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
