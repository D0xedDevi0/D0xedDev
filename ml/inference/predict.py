"""
predict.py
----------
CLI inference tool: load a saved model artifact and score a single token
record, printing a ``scam_score`` in [0, 1].

Usage examples
--------------
# Score from a JSON file:
    python -m ml.inference.predict --model ml/models/model.joblib \
           --input token.json

# Score from inline JSON string:
    python -m ml.inference.predict --model ml/models/model.joblib \
           --json '{"holder_count": 80, "lp_locked": 0, "age_days": 2, ...}'

# Use default model path (ml/models/model.joblib) with a JSON file:
    python -m ml.inference.predict --input token.json

Exit codes
----------
0  – success
1  – model or input file not found / parse error
"""

import argparse
import json
import pathlib
import sys

import joblib
import pandas as pd

from ml.pipelines.feature_builder import build_features

DEFAULT_MODEL_PATH = (
    pathlib.Path(__file__).resolve().parents[1] / "models" / "model.joblib"
)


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

    TODO: add threshold calibration once the dataset grows.
    TODO: return a structured object with feature importances for explainability.
    """
    model_path = pathlib.Path(model_path)
    if not model_path.exists():
        raise FileNotFoundError(
            f"Model not found: {model_path}. "
            "Run `python -m ml.pipelines.train` first."
        )

    model = joblib.load(model_path)

    # Wrap single record in a DataFrame for the feature builder
    df = pd.DataFrame([record])
    X = build_features(df, train=False)

    # Align columns to what the model was trained on
    if not hasattr(model, "feature_names_in_"):
        raise AttributeError(
            "The loaded model does not expose 'feature_names_in_'. "
            "Re-train the model using the current pipeline to ensure "
            "consistent feature ordering."
        )
    expected_cols = list(model.feature_names_in_)
    for col in expected_cols:
        if col not in X.columns:
            X[col] = 0.0
    X = X[expected_cols]

    scam_score = float(model.predict_proba(X)[0, 1])
    return scam_score


def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Run scam-prediction inference on a single token record."
    )
    parser.add_argument(
        "--model",
        default=str(DEFAULT_MODEL_PATH),
        help="Path to model artifact (default: ml/models/model.joblib)",
    )

    source_group = parser.add_mutually_exclusive_group(required=True)
    source_group.add_argument(
        "--input",
        metavar="FILE",
        help="Path to a JSON file containing the token record.",
    )
    source_group.add_argument(
        "--json",
        metavar="JSON_STRING",
        help="Inline JSON string of the token record.",
    )
    return parser.parse_args()


def main() -> None:
    args = _parse_args()

    # Load token record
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
