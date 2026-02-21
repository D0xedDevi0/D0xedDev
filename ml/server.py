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
    GET  /health   — liveness + model-ready flag
    POST /predict  — score a single token record

Train the model first if it has not been trained yet:
    python -m ml.pipelines.train
"""

import os
import pathlib
import signal
import sys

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


@app.route("/health")
def health():
    """Liveness probe — also reports whether the model artifact is present."""
    if _is_shutting_down:
        return jsonify({"status": "shutting_down", "service": "ml-inference"}), 503
    return jsonify(
        {
            "status": "ok",
            "service": "ml-inference",
            "model_ready": MODEL_PATH.exists(),
            "model_path": str(MODEL_PATH),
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

    if not MODEL_PATH.exists():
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

        score = ml_predict(data, model_path=MODEL_PATH)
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


def main() -> None:
    port = int(os.environ.get("ML_MODEL_SERVER_PORT", 5001))
    model_status = "✅ READY" if MODEL_PATH.exists() else "⚠️  NOT TRAINED (run: python -m ml.pipelines.train)"
    print(f"🧠 D0xedDev ML Model Server")
    print(f"   Port  : {port}")
    print(f"   Model : {model_status}")
    print(f"   Endpoints: GET /health  |  POST /predict")
    app.run(host="0.0.0.0", port=port)


if __name__ == "__main__":
    main()
