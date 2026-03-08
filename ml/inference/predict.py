"""
predict.py
----------
Dual-mode module:

1. **Flask HTTP inference server** (default when invoked as a module):
   The TypeScript scam detector calls this to get ML-enhanced predictions.

   ``python -m ml.inference.predict``

   Endpoints::

       POST /predict
           Body:  { "features": { "safety_score": 72, "initial_liquidity_eth": 1.5, ... } }
           Response: { "is_scam_probability": 0.23, "prediction": "safe",
                       "model_version": "v1.0", "confidence": 0.77 }

       GET /health
           Response: { "status": "ok", "model_loaded": true }

2. **CLI scorer** (when called with --input / --json flags):
   Score a single token record and print the result.

   ``python -m ml.inference.predict --json '{"safety_score": 40, ...}'``

Environment variables
---------------------
ML_MODEL_PATH        Path to model artifact (default: ml/models/model.joblib)
ML_INFERENCE_PORT    HTTP server port (default: 5050)
"""

from __future__ import annotations

import argparse
import json
import os
import pathlib
import sys

import joblib
import pandas as pd

from ml.features.feature_extractor import FEATURE_NAMES, extract_features

_env_model_path = os.environ.get("ML_MODEL_PATH", "")
_MODELS_DIR = pathlib.Path(__file__).resolve().parents[1] / "models"

if _env_model_path:
    DEFAULT_MODEL_PATH = pathlib.Path(_env_model_path)
else:
    # Prefer the LightGBM model when present; fall back to baseline model.
    _lgbm_path = _MODELS_DIR / "lgbm_model.joblib"
    _baseline_path = _MODELS_DIR / "model.joblib"
    DEFAULT_MODEL_PATH = _lgbm_path if _lgbm_path.exists() else _baseline_path

_MODEL_VERSION = "v1.0"

# ---------------------------------------------------------------------------
# Core prediction function (used by both server and CLI modes)
# ---------------------------------------------------------------------------


def predict(
    record: dict,
    model_path: str | pathlib.Path = DEFAULT_MODEL_PATH,
) -> float:
    """Score a single token record and return a scam probability in [0, 1].

    Parameters
    ----------
    record:
        Dictionary of raw token fields (same schema as the training CSV).
    model_path:
        Path to the joblib-serialised model artifact.

    Returns
    -------
    float
        ``scam_score`` ∈ [0, 1] where higher means more likely a scam.
    """
    model_path = pathlib.Path(model_path)
    if not model_path.exists():
        raise FileNotFoundError(
            f"Model not found: {model_path}. "
            "Run `python -m ml.pipelines.train` first."
        )

    model = joblib.load(model_path)
    features = extract_features(record)
    X = [[features[f] for f in FEATURE_NAMES]]

    scam_score = float(model.predict_proba(X)[0, 1])
    return scam_score


# ---------------------------------------------------------------------------
# Flask HTTP server mode
# ---------------------------------------------------------------------------

def _create_flask_app(model_path: pathlib.Path):
    """Build and return the Flask application."""
    try:
        from flask import Flask, jsonify, request  # noqa: PLC0415
    except ImportError:
        print(
            "[predict] ERROR: Flask is not installed.\n"
            "  Run: pip install flask  OR  pip install -r ml/requirements.txt",
            file=sys.stderr,
        )
        sys.exit(1)

    app = Flask(__name__)

    # Load model once at startup
    _model = None
    _model_loaded = False

    def _get_model():
        nonlocal _model, _model_loaded
        if _model is None and model_path.exists():
            _model = joblib.load(model_path)
            _model_loaded = True
        return _model

    @app.route("/health")
    def health():
        """Liveness probe — also reports whether the model artifact is ready."""
        return jsonify({
            "status": "ok",
            "model_loaded": model_path.exists(),
            "model_path": str(model_path),
        })

    @app.route("/predict", methods=["POST"])
    def predict_endpoint():
        """Score a token and return ML-enhanced prediction.

        Accepts two body shapes for flexibility:

        Shape A (flat dict of raw token fields)::

            { "safety_score": 72, "initial_liquidity_eth": 1.5, ... }

        Shape B (wrapper with "features" key — used by ml_bridge.ts)::

            { "features": { "safety_score": 72, "initial_liquidity_eth": 1.5, ... } }
        """
        body = request.get_json(silent=True)
        if not body or not isinstance(body, dict):
            return jsonify({"error": "Request body must be a non-empty JSON object."}), 400

        # Unwrap "features" envelope if present
        token_data = body.get("features", body)

        model = _get_model()
        if model is None:
            return jsonify({
                "error": (
                    "Model artifact not found. "
                    "Train the model first: python -m ml.pipelines.train"
                )
            }), 503

        try:
            features = extract_features(token_data)
            X = [[features[f] for f in FEATURE_NAMES]]
            proba = model.predict_proba(X)[0]
            is_scam_prob = float(proba[1])
            confidence = float(max(proba))

            if is_scam_prob >= 0.7:
                prediction = "scam"
            elif is_scam_prob >= 0.4:
                prediction = "suspicious"
            else:
                prediction = "safe"

            return jsonify({
                "is_scam_probability": round(is_scam_prob, 4),
                "prediction": prediction,
                "confidence": round(confidence, 4),
                "model_version": _MODEL_VERSION,
            })
        except (ValueError, KeyError, AttributeError, TypeError, OSError) as exc:
            app.logger.error("Prediction failed: %s", exc)
            return jsonify({"error": str(exc)}), 500

    return app


def run_server(model_path: pathlib.Path | None = None) -> None:
    """Start the Flask HTTP inference server on port 5050."""
    if model_path is None:
        # Prefer LightGBM model over baseline at server startup
        lgbm_path = _MODELS_DIR / "lgbm_model.joblib"
        model_path = lgbm_path if lgbm_path.exists() else DEFAULT_MODEL_PATH
    port = int(os.environ.get("ML_INFERENCE_PORT", 5050))
    model_status = "✅ READY" if model_path.exists() else "⚠️  NOT TRAINED"
    print(f"🧠 D0XEDDEV ML Inference Server")
    print(f"   Port  : {port}")
    print(f"   Model : {model_status} ({model_path})")
    print(f"   Endpoints: GET /health  |  POST /predict")
    app = _create_flask_app(model_path)
    app.run(host="0.0.0.0", port=port)


# ---------------------------------------------------------------------------
# CLI mode
# ---------------------------------------------------------------------------


def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "D0XEDDEV ML inference — starts HTTP server when run without flags, "
            "or scores a single token record in CLI mode."
        )
    )
    parser.add_argument(
        "--model",
        default=str(DEFAULT_MODEL_PATH),
        help="Path to model artifact (default: ml/models/model.joblib)",
    )
    source_group = parser.add_mutually_exclusive_group()
    source_group.add_argument(
        "--input",
        metavar="FILE",
        help="Path to a JSON file containing the token record (CLI mode).",
    )
    source_group.add_argument(
        "--json",
        metavar="JSON_STRING",
        help="Inline JSON string of the token record (CLI mode).",
    )
    return parser.parse_args()


def main() -> None:
    args = _parse_args()

    # No input flags → server mode
    if args.input is None and args.json is None:
        run_server(pathlib.Path(args.model))
        return

    # --- CLI scoring mode ---
    if args.input:
        input_path = pathlib.Path(args.input)
        if not input_path.exists():
            print(f"[predict] ERROR: input file not found: {input_path}", file=sys.stderr)
            sys.exit(1)
        with input_path.open() as fh:
            record = json.load(fh)
    else:
        try:
            record = json.loads(args.json)
        except json.JSONDecodeError as exc:
            print(f"[predict] ERROR: invalid JSON – {exc}", file=sys.stderr)
            sys.exit(1)

    try:
        score = predict(record, model_path=args.model)
    except FileNotFoundError as exc:
        print(f"[predict] ERROR: {exc}", file=sys.stderr)
        sys.exit(1)

    verdict = "🚨 SCAM" if score >= 0.5 else "✅ LEGIT"
    print(f"scam_score: {score:.4f}  →  {verdict}")


if __name__ == "__main__":
    main()
