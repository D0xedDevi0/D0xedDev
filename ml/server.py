"""
ml/server.py
------------
Flask HTTP server wrapping the D0xedDev ML scam-prediction model.

Exposes a single POST /predict endpoint that accepts a JSON object of
token features and returns a ``scam_score`` in [0, 1].

Usage
-----
    # From the repo root:
    python -m ml.server

    # Custom port (default: ML_MODEL_SERVER_PORT env var, fallback 5001):
    ML_MODEL_SERVER_PORT=5002 python -m ml.server

Endpoints
---------
    GET  /health          — liveness + model-ready flag
    POST /predict         — score a single token record (baseline model)
    POST /api/scam-score  — score a token with the retrained model (trading-engine features)

Train the baseline model first if it has not been trained yet:
    python -m ml.pipelines.train

Retrain with trading history:
    python -m ml.pipelines.retrain
"""

import os
import pathlib
import signal
import sys

import numpy as np

try:
    from flask import Flask, jsonify, request
except ImportError:
    print(
        "[ml.server] ERROR: Flask is not installed.\n"
        "  Run:  pip install flask\n"
        "  Or:   pip install -r ml/requirements.txt",
        file=sys.stderr,
    )
    sys.exit(1)

MODEL_PATH = pathlib.Path(__file__).resolve().parent / "models" / "model.joblib"
_MODELS_DIR = pathlib.Path(__file__).resolve().parent / "models"

# LightGBM model — preferred over the baseline model when present.
# Produced by ml/models/lightgbm_trainer.py or ml/pipelines/retrain.py.
LGBM_MODEL_PATH = _MODELS_DIR / "lgbm_model.joblib"

# Retrain-pipeline model paths (produced by ml/pipelines/retrain.py)
RETRAIN_MODEL_PATH = _MODELS_DIR / "scam_model_latest.pkl"
RETRAIN_SCALER_PATH = _MODELS_DIR / "scaler_latest.pkl"

# Features expected by the retrained model (must match retrain.py)
_RETRAIN_FEATURES = ["pool_age_blocks", "initial_liquidity", "volume_1h", "safety_score"]

# Scam classification threshold — tokens with scam_probability above this are flagged
_SCAM_THRESHOLD = float(os.environ.get("SCAM_THRESHOLD", "0.5"))

app = Flask(__name__)

# ---------------------------------------------------------------------------
# Graceful shutdown — PM2 sends SIGTERM on ``pm2 stop`` / ``pm2 reload``.
# The flag causes new requests to return 503 so the load-balancer can stop
# routing to this worker, then the process exits cleanly.
# ---------------------------------------------------------------------------
_is_shutting_down = False


def _handle_shutdown(sig, frame):  # pragma: no cover
    """Handle SIGTERM / SIGINT for graceful shutdown under PM2."""
    global _is_shutting_down
    _is_shutting_down = True
    print("[ml.server] Received signal %d — shutting down gracefully..." % sig, flush=True)
    sys.exit(0)


signal.signal(signal.SIGTERM, _handle_shutdown)
signal.signal(signal.SIGINT, _handle_shutdown)


def _load_retrain_model():
    """Load the latest retrained model + scaler produced by retrain.py.

    Returns (model, scaler) or (None, None) if the artifacts are not yet available.
    """
    if RETRAIN_MODEL_PATH.exists() and RETRAIN_SCALER_PATH.exists():
        import joblib  # noqa: PLC0415 – intentional lazy import

        model = joblib.load(RETRAIN_MODEL_PATH)
        scaler = joblib.load(RETRAIN_SCALER_PATH)
        print(f"[ml.server] Retrain model loaded from {RETRAIN_MODEL_PATH}")
        return model, scaler
    return None, None


# Attempt to load the retrained model at startup (may not exist on first run)
app.retrain_model, app.retrain_scaler = _load_retrain_model()


@app.route("/health")
def health():
    """Liveness probe — also reports whether the model artifact is present."""
    if _is_shutting_down:
        return jsonify({"status": "shutting_down", "service": "ml-inference"}), 503
    active_model = LGBM_MODEL_PATH if LGBM_MODEL_PATH.exists() else MODEL_PATH
    return jsonify(
        {
            "status": "ok",
            "service": "ml-inference",
            "model_ready": active_model.exists(),
            "model_path": str(active_model),
            "lgbm_available": LGBM_MODEL_PATH.exists(),
        }
    )


@app.route("/predict", methods=["POST"])
def predict():
    """
    Score a single token record.

    Request body (JSON):
        A dict of raw token features matching the training schema.
        Example minimal record::

            {
              "holder_count": 120,
              "lp_locked": 1,
              "age_days": 14,
              "deployer_tx_count": 25,
              "deployer_balance_pct": 5.2,
              "top10_concentration_pct": 42.0,
              "liquidity_eth": 2.5,
              "has_mint_function": 0,
              "is_proxy": 0,
              "is_honeypot": 0,
              "contract_verified": 1
            }

    Response (JSON):
        {
          "scam_score": 0.1234,
          "verdict": "LEGIT",
          "model": "gradient_boosting_v1"
        }

    Errors:
        400 — missing or unparseable body
        503 — model not trained yet
    """
    data = request.get_json(silent=True)
    if not data or not isinstance(data, dict):
        return jsonify({"error": "Request body must be a non-empty JSON object of token features."}), 400

    if _is_shutting_down:
        return jsonify({"error": "Server is shutting down, please retry."}), 503

    # Prefer LightGBM model when available; fall back to baseline
    active_model_path = LGBM_MODEL_PATH if LGBM_MODEL_PATH.exists() else MODEL_PATH

    if not active_model_path.exists():
        return jsonify(
            {
                "error": (
                    "Model artifact not found. "
                    "Train the model first: python -m ml.pipelines.train"
                )
            }
        ), 503

    try:
        from ml.inference.predict import predict as ml_predict  # lazy import

        score = ml_predict(data, model_path=active_model_path)
        verdict = "SCAM" if score >= 0.5 else "LEGIT"
        return jsonify(
            {
                "scam_score": round(float(score), 4),
                "verdict": verdict,
                "model": "gradient_boosting_v1",
            }
        )
    except Exception as exc:  # noqa: BLE001
        app.logger.error("Prediction failed: %s", exc)
        return jsonify({"error": str(exc)}), 500


@app.route("/api/scam-score", methods=["POST"])
def scam_score():
    """Score a token using the latest retrained model from the trading-history pipeline.

    Request body (JSON):
        {
          "token_address": "0x...",
          "pool_age_blocks": 5000,
          "initial_liquidity": 50000,
          "volume_1h": 1200,
          "safety_score": 0.8
        }

    Response (JSON):
        {
          "token_address": "0x...",
          "scam_probability": 0.72,
          "classification": "SCAM",
          "confidence": 0.72
        }

    Errors:
        400 — missing or unparseable body
        503 — retrained model not available (run: python -m ml.pipelines.retrain)
    """
    data = request.get_json(silent=True)
    if not data or not isinstance(data, dict):
        return jsonify({"error": "Request body must be a non-empty JSON object of token features."}), 400

    # Reload retrained model if it wasn't available at startup but now exists
    if app.retrain_model is None:
        app.retrain_model, app.retrain_scaler = _load_retrain_model()

    if app.retrain_model is None:
        return jsonify(
            {
                "error": (
                    "Retrained model not found. "
                    "Run the retrain pipeline first: python -m ml.pipelines.retrain"
                )
            }
        ), 503

    try:
        features = np.array(
            [[data.get(f, 0.0) for f in _RETRAIN_FEATURES]],
            dtype=float,
        )
        features_scaled = app.retrain_scaler.transform(features)
        probabilities = app.retrain_model.predict_proba(features_scaled)[0]
        scam_prob = float(probabilities[1])
        classification = "SCAM" if scam_prob >= _SCAM_THRESHOLD else "LEGITIMATE"
        return jsonify(
            {
                "token_address": data.get("token_address", ""),
                "scam_probability": round(scam_prob, 4),
                "classification": classification,
                "confidence": round(float(max(probabilities)), 4),
            }
        )
    except Exception as exc:  # noqa: BLE001
        app.logger.error("scam-score prediction failed: %s", exc)
        return jsonify({"error": str(exc)}), 500


def main() -> None:
    port = int(os.environ.get("ML_MODEL_SERVER_PORT", 5001))
    active_model = LGBM_MODEL_PATH if LGBM_MODEL_PATH.exists() else MODEL_PATH
    model_status = (
        "✅ READY" if active_model.exists()
        else "⚠️  NOT TRAINED (run: python -m ml.pipelines.train)"
    )
    lgbm_status = (
        "✅ READY" if LGBM_MODEL_PATH.exists()
        else "⚠️  NOT TRAINED (run: python -m ml.models.lightgbm_trainer)"
    )
    retrain_status = (
        "✅ READY" if RETRAIN_MODEL_PATH.exists()
        else "⚠️  NOT TRAINED (run: python -m ml.pipelines.retrain)"
    )
    print("🧠 D0xedDev ML Model Server")
    print(f"   Port  : {port}")
    print(f"   Active model   : {active_model} [{model_status}]")
    print(f"   LightGBM model : {lgbm_status}")
    print(f"   Retrain model  : {retrain_status}")
    print("   Endpoints: GET /health  |  POST /predict  |  POST /api/scam-score")
    app.run(host="0.0.0.0", port=port)


if __name__ == "__main__":
    main()
