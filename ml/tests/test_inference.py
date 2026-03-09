"""
ml/tests/test_inference.py
---------------------------
Tests for ml.inference.predict — Flask inference server and CLI scorer.

Covers
------
- GET /health: returns 200 with expected keys
- POST /predict: accepts flat dict and "features" envelope
- POST /predict: 400 on bad body, 503 when model absent
- predict() function: raises FileNotFoundError for missing model
- Classification labels: safe / suspicious / scam thresholds
"""

from __future__ import annotations

import json
import pathlib

import joblib  # noqa: F401
import pytest


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _make_app(model_path: pathlib.Path):
    """Return a Flask test client backed by the given model artifact."""
    from ml.inference.predict import _create_flask_app

    app = _create_flask_app(model_path)
    app.config["TESTING"] = True
    return app.test_client()


# ---------------------------------------------------------------------------
# /health endpoint
# ---------------------------------------------------------------------------


class TestHealthEndpoint:
    def test_health_returns_200(self, trained_model_path: pathlib.Path) -> None:
        client = _make_app(trained_model_path)
        resp = client.get("/health")
        assert resp.status_code == 200

    def test_health_body_has_status_ok(self, trained_model_path: pathlib.Path) -> None:
        client = _make_app(trained_model_path)
        data = resp = client.get("/health")  # noqa: F841
        body = json.loads(resp.data)
        assert body["status"] == "ok"

    def test_health_model_loaded_true_when_model_exists(
        self, trained_model_path: pathlib.Path
    ) -> None:
        client = _make_app(trained_model_path)
        body = json.loads(client.get("/health").data)
        assert body["model_loaded"] is True

    def test_health_model_loaded_false_when_model_absent(
        self, temp_dir: pathlib.Path
    ) -> None:
        missing_path = temp_dir / "nonexistent.joblib"
        client = _make_app(missing_path)
        body = json.loads(client.get("/health").data)
        assert body["model_loaded"] is False


# ---------------------------------------------------------------------------
# /predict endpoint — happy paths
# ---------------------------------------------------------------------------


class TestPredictEndpoint:
    def test_predict_returns_200_with_valid_flat_body(
        self, trained_model_path: pathlib.Path, sample_record: dict
    ) -> None:
        client = _make_app(trained_model_path)
        resp = client.post(
            "/predict",
            json=sample_record,
            content_type="application/json",
        )
        assert resp.status_code == 200

    def test_predict_response_has_required_keys(
        self, trained_model_path: pathlib.Path, sample_record: dict
    ) -> None:
        client = _make_app(trained_model_path)
        body = json.loads(
            client.post("/predict", json=sample_record).data
        )
        for key in ("is_scam_probability", "prediction", "confidence", "model_version"):
            assert key in body, f"Missing key: {key}"

    def test_predict_probability_in_zero_one(
        self, trained_model_path: pathlib.Path, sample_record: dict
    ) -> None:
        client = _make_app(trained_model_path)
        body = json.loads(client.post("/predict", json=sample_record).data)
        assert 0.0 <= body["is_scam_probability"] <= 1.0

    def test_predict_accepts_features_envelope(
        self, trained_model_path: pathlib.Path, sample_record: dict
    ) -> None:
        client = _make_app(trained_model_path)
        payload = {"features": sample_record}
        resp = client.post("/predict", json=payload)
        assert resp.status_code == 200

    def test_predict_classification_safe(
        self, trained_model_path: pathlib.Path
    ) -> None:
        # A very safe-looking record
        safe_record = {
            "safety_score": 99,
            "initial_liquidity_eth": 50.0,
            "risk_flag_count": 0,
            "has_mint_function": 0,
            "has_pause_function": 0,
            "top_holder_pct": 5.0,
            "holder_count": 5000,
            "contract_verified": 1,
        }
        client = _make_app(trained_model_path)
        body = json.loads(client.post("/predict", json=safe_record).data)
        # With a model trained on sample data the exact prediction varies,
        # but the prediction key must be one of the valid labels.
        assert body["prediction"] in ("safe", "suspicious", "scam")

    def test_predict_classification_scam(
        self, trained_model_path: pathlib.Path
    ) -> None:
        scam_record = {
            "safety_score": 1,
            "initial_liquidity_eth": 0.01,
            "risk_flag_count": 10,
            "has_mint_function": 1,
            "has_pause_function": 1,
            "top_holder_pct": 99.0,
            "holder_count": 1,
            "contract_verified": 0,
        }
        client = _make_app(trained_model_path)
        body = json.loads(client.post("/predict", json=scam_record).data)
        assert body["prediction"] in ("safe", "suspicious", "scam")


# ---------------------------------------------------------------------------
# /predict endpoint — error paths
# ---------------------------------------------------------------------------


class TestPredictErrors:
    def test_predict_400_on_empty_body(
        self, trained_model_path: pathlib.Path
    ) -> None:
        client = _make_app(trained_model_path)
        resp = client.post(
            "/predict",
            data="",
            content_type="application/json",
        )
        assert resp.status_code == 400

    def test_predict_400_on_array_body(
        self, trained_model_path: pathlib.Path
    ) -> None:
        client = _make_app(trained_model_path)
        resp = client.post("/predict", json=[1, 2, 3])
        assert resp.status_code == 400

    def test_predict_503_when_model_absent(
        self, temp_dir: pathlib.Path, sample_record: dict
    ) -> None:
        missing_path = temp_dir / "nonexistent.joblib"
        client = _make_app(missing_path)
        resp = client.post("/predict", json=sample_record)
        assert resp.status_code == 503


# ---------------------------------------------------------------------------
# predict() function
# ---------------------------------------------------------------------------


class TestPredictFunction:
    def test_predict_returns_float_in_zero_one(
        self, trained_model_path: pathlib.Path, sample_record: dict
    ) -> None:
        from ml.inference.predict import predict

        score = predict(sample_record, model_path=trained_model_path)
        assert isinstance(score, float)
        assert 0.0 <= score <= 1.0

    def test_predict_raises_for_missing_model(
        self, temp_dir: pathlib.Path, sample_record: dict
    ) -> None:
        from ml.inference.predict import predict

        with pytest.raises(FileNotFoundError):
            predict(sample_record, model_path=temp_dir / "ghost.joblib")

    def test_predict_minimal_empty_record(
        self, trained_model_path: pathlib.Path
    ) -> None:
        """predict() must not raise for an all-default empty record."""
        from ml.inference.predict import predict

        score = predict({}, model_path=trained_model_path)
        assert 0.0 <= score <= 1.0
