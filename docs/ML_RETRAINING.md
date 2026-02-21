# ML Retraining Guide

## Overview

The ML retraining pipeline closes the feedback loop between the trading engine
and the scam-prediction model.  Every night, closed positions from the trading
engine are converted to labelled training examples and used to retrain the model,
improving accuracy over time.

```
Trading Engine (Base Mainnet)
    ↓
skills/trading-engine/data/positions.json
skills/trading-engine/data/signals-log.json
    ↓
scripts/ml-dataset-generator.ts  (TypeScript transformer)
    ↓
ml/datasets/generated_training_data.csv  (labelled feature vectors)
    ↓
ml/pipelines/retrain.py  (combines baseline + generated data, retrains model)
    ↓
ml/models/scam_model_<timestamp>.pkl  +  scam_model_latest.pkl (symlink)
    ↓
ml/server.py  →  POST /api/scam-score  (fresh inference)
```

## Files

| File | Purpose |
|---|---|
| `scripts/ml-dataset-generator.ts` | Extract closed positions + signals → CSV |
| `ml/pipelines/retrain.py` | Combine datasets, retrain, save model |
| `ml/server.py` | Flask server; exposes `/api/scam-score` |
| `ecosystem.config.js` | PM2 config — nightly cron for retrain |
| `ml/datasets/generated_training_data.csv` | Auto-generated (git-ignored) |
| `ml/models/scam_model_latest.pkl` | Symlink to most recent model |
| `ml/models/scaler_latest.pkl` | Symlink to most recent scaler |

## Local Development

### 1. Generate training data from trading history

```bash
npx tsx scripts/ml-dataset-generator.ts
```

Output: `ml/datasets/generated_training_data.csv`

### 2. Retrain the model

```bash
python -m ml.pipelines.retrain
```

Output:
- `ml/models/scam_model_<timestamp>.pkl`
- `ml/models/scaler_<timestamp>.pkl`
- `ml/models/scam_model_latest.pkl` → symlink
- `ml/models/scaler_latest.pkl` → symlink

### 3. Start the ML server

```bash
python -m ml.server
```

The server loads the retrained model on startup and exposes:

- `GET  /health` — liveness probe
- `POST /predict` — baseline model inference (original feature schema)
- `POST /api/scam-score` — retrained model inference (trading-engine feature schema)

## API Reference

### POST /api/scam-score

Score a token with the retrained model.

**Request body:**
```json
{
  "token_address": "0xABC123",
  "pool_age_blocks": 5000,
  "initial_liquidity": 50000.0,
  "volume_1h": 1200.0,
  "safety_score": 0.8
}
```

**Response:**
```json
{
  "token_address": "0xABC123",
  "scam_probability": 0.12,
  "classification": "LEGITIMATE",
  "confidence": 0.88
}
```

**Error responses:**

| Status | Meaning |
|---|---|
| 400 | Missing or malformed request body |
| 503 | Model not yet trained — run `python -m ml.pipelines.retrain` |
| 500 | Internal prediction error |

## Production Deployment

### Start all services

```bash
pm2 start ecosystem.config.js
pm2 save
```

This starts:
- `ml-server` — always-on Flask inference server
- `ml-retrain` — cron job that runs at **2 AM daily**

### Monitor

```bash
# View retrain logs (last 100 lines)
pm2 logs ml-retrain --lines 100

# Check model freshness
ls -lh ml/models/scam_model_latest.pkl

# Manual retrain trigger
pm2 restart ml-retrain
```

### Log files

| File | Contents |
|---|---|
| `/var/log/pm2/ml-server-out.log` | ML server stdout |
| `/var/log/pm2/ml-server-error.log` | ML server stderr |
| `/var/log/pm2/ml-retrain-out.log` | Retrain pipeline stdout |
| `/var/log/pm2/ml-retrain-error.log` | Retrain pipeline stderr |

## Label Heuristic

Closed positions are labelled as follows:

| Condition | Label | Reasoning |
|---|---|---|
| `pnl_usd > 0` | `legitimate` | Profitable exit — likely not a scam |
| `pnl_usd ≤ 0` | `scam` | Loss — possibly rug-pull or honeypot |

> **Note:** This is a heuristic. Losses can occur on legitimate tokens due to
> market conditions.  As the dataset grows, manual review and override labels
> can be added to `generated_training_data.csv` before retraining.

## Success Criteria

- [x] Dataset generator transforms trading history to CSV
- [x] Retraining pipeline combines baseline + generated datasets
- [x] Model accuracy reported after each retrain
- [x] Latest model saved with timestamp + symlink
- [x] ML server loads latest model on startup
- [x] Nightly cron job runs automatically (via PM2)
- [x] Retrain logs captured in PM2
- [x] `/api/scam-score` returns predictions from retrained model
- [ ] Model accuracy improves over time (baseline → with real data)
- [ ] Dataset grows as trading engine generates more signals
