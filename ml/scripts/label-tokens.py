"""
ml/scripts/label-tokens.py
---------------------------
Apply heuristic labeling rules to raw Basescan token data to produce a
labeled dataset suitable for ML scam-detection training.

Labeling rules
--------------
is_scam = 1 (positive — likely scam) when ANY of:
  • deployer has created 5+ tokens (serial deployer)
  • holder_count < 10  (very few holders — likely never went live)
  • source code not verified (is_verified == 0)
  • deployer_tx_count < 5 (fresh/throwaway wallet)
  • total_supply >= 1 trillion (1e12 tokens — classic supply inflation trick)

is_scam = 0 (negative — likely legitimate) when ALL of:
  • deployer_token_count < 3 (not a serial deployer)
  • is_verified == 1 (source code verified)
  • holder_count > 100 (meaningful adoption)
  • deployer_tx_count > 50 (established wallet)

is_scam = -1 (uncertain — excluded from training) otherwise.

Uncertain samples are written to the output file for auditability but are
filtered out before appending to the master training dataset.

Usage::

    python3 ml/scripts/label-tokens.py
    python3 ml/scripts/label-tokens.py --input ml/data/basescan-tokens-2024-01-15.json
    python3 ml/scripts/label-tokens.py --input ml/data/basescan-tokens-2024-01-15.json \\
                                        --output ml/data/labeled-tokens-2024-01-15.json

IMPORTANT — Label quality disclaimer
--------------------------------------
These labels are **heuristic approximations**, not ground truth.  They are
designed to bootstrap the model with a reasonable signal, but they will
produce both false positives (legitimate tokens flagged as scams) and false
negatives (actual scams not caught).  Treat the resulting model as a
probabilistic risk signal, not a definitive oracle.
"""

from __future__ import annotations

import argparse
import json
import logging
import pathlib
import sys
from datetime import datetime, timezone
from typing import Any

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
DATA_DIR = REPO_ROOT / "ml" / "data"
TRAINING_SAMPLES_PATH = DATA_DIR / "training-samples.json"

SCAM_DEPLOYER_TOKEN_THRESHOLD = 5        # serial deployer flag
SCAM_HOLDER_COUNT_THRESHOLD = 10         # near-zero adoption
SCAM_DEPLOYER_TX_THRESHOLD = 5           # fresh wallet
SCAM_TOTAL_SUPPLY_THRESHOLD = 1_000_000_000_000  # 1 trillion

LEGIT_DEPLOYER_TOKEN_THRESHOLD = 3       # not a serial deployer (upper limit)
LEGIT_HOLDER_COUNT_MIN = 100             # meaningful adoption
LEGIT_DEPLOYER_TX_MIN = 50              # established wallet

logging.basicConfig(
    level=logging.INFO,
    format="[label-tokens] %(levelname)s %(message)s",
)
log = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Labeling logic
# ---------------------------------------------------------------------------

def _parse_total_supply(raw: str | int | float) -> float:
    """Parse a raw total_supply value to a float, returning 0.0 on failure."""
    try:
        return float(str(raw).replace(",", ""))
    except (ValueError, TypeError):
        return 0.0


def label_token(token: dict[str, Any]) -> int:
    """Apply heuristic rules and return 1 (scam), 0 (legit), or -1 (uncertain).

    Parameters
    ----------
    token:
        A single token feature dict as produced by fetch-basescan-tokens.py.

    Returns
    -------
    int
        1 = scam, 0 = legit, -1 = uncertain (excluded from training).
    """
    deployer_token_count: int = int(token.get("deployer_token_count", 0) or 0)
    holder_count: int = int(token.get("holder_count", 0) or 0)
    is_verified: int = int(token.get("is_verified", 0) or 0)
    deployer_tx_count: int = int(token.get("deployer_tx_count", 0) or 0)
    total_supply: float = _parse_total_supply(token.get("total_supply", 0))

    # --- Positive (scam) signals ---
    scam_flags: list[str] = []
    if deployer_token_count >= SCAM_DEPLOYER_TOKEN_THRESHOLD:
        scam_flags.append(f"serial_deployer({deployer_token_count})")
    if holder_count < SCAM_HOLDER_COUNT_THRESHOLD:
        scam_flags.append(f"low_holders({holder_count})")
    if is_verified == 0:
        scam_flags.append("unverified_source")
    if deployer_tx_count < SCAM_DEPLOYER_TX_THRESHOLD:
        scam_flags.append(f"fresh_wallet({deployer_tx_count})")
    if total_supply >= SCAM_TOTAL_SUPPLY_THRESHOLD:
        scam_flags.append(f"huge_supply({total_supply:.2e})")

    if scam_flags:
        return 1

    # --- Negative (legitimate) signals — ALL conditions must hold ---
    if (
        deployer_token_count < LEGIT_DEPLOYER_TOKEN_THRESHOLD
        and is_verified == 1
        and holder_count > LEGIT_HOLDER_COUNT_MIN
        and deployer_tx_count > LEGIT_DEPLOYER_TX_MIN
    ):
        return 0

    # --- Uncertain ---
    return -1


def label_dataset(tokens: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Apply labeling rules to a list of token feature dicts.

    Returns a new list with an added ``is_scam`` key and a ``label_reason``
    key for auditability.
    """
    labeled: list[dict[str, Any]] = []
    counts = {1: 0, 0: 0, -1: 0}

    for token in tokens:
        result = dict(token)
        label = label_token(token)
        result["is_scam"] = label
        result["labeled_at"] = datetime.now(timezone.utc).isoformat()
        labeled.append(result)
        counts[label] += 1

    total = len(labeled)
    log.info(
        "Labeling complete: %d total — %d scam (%.0f%%), %d legit (%.0f%%), %d uncertain (%.0f%%)",
        total,
        counts[1], counts[1] / total * 100 if total else 0,
        counts[0], counts[0] / total * 100 if total else 0,
        counts[-1], counts[-1] / total * 100 if total else 0,
    )
    return labeled


# ---------------------------------------------------------------------------
# Master training dataset merge
# ---------------------------------------------------------------------------

def _load_training_samples() -> list[dict[str, Any]]:
    """Load the master training samples file, returning an empty list if absent."""
    if not TRAINING_SAMPLES_PATH.exists():
        return []
    try:
        with TRAINING_SAMPLES_PATH.open() as fh:
            data = json.load(fh)
        return data if isinstance(data, list) else []
    except (json.JSONDecodeError, OSError) as exc:
        log.warning("Could not read training-samples.json: %s", exc)
        return []


def _save_training_samples(samples: list[dict[str, Any]]) -> None:
    TRAINING_SAMPLES_PATH.parent.mkdir(parents=True, exist_ok=True)
    with TRAINING_SAMPLES_PATH.open("w") as fh:
        json.dump(samples, fh, indent=2)


def append_to_master(labeled_tokens: list[dict[str, Any]]) -> int:
    """Append newly labeled tokens (label != -1) to the master training dataset.

    Deduplicates by ``contract_address`` to avoid training on the same token
    twice.

    Returns
    -------
    int
        Number of new samples actually added (after deduplication).
    """
    existing = _load_training_samples()
    existing_addresses: set[str] = {
        s.get("contract_address", "").lower() for s in existing
    }

    new_samples = [
        t for t in labeled_tokens
        if t.get("is_scam") != -1
        and t.get("contract_address", "").lower() not in existing_addresses
    ]

    if new_samples:
        combined = existing + new_samples
        _save_training_samples(combined)
        log.info(
            "Appended %d new samples to training-samples.json (total: %d)",
            len(new_samples), len(combined),
        )
    else:
        log.info("No new samples to append (all already present or uncertain).")

    return len(new_samples)


# ---------------------------------------------------------------------------
# Main runner
# ---------------------------------------------------------------------------

def run_labeler(
    input_path: str | pathlib.Path | None = None,
    output_path: str | pathlib.Path | None = None,
) -> tuple[pathlib.Path, int]:
    """Run the labeling pipeline.

    Parameters
    ----------
    input_path:
        Path to the raw Basescan token JSON file.  If None, looks for the
        most recent ``basescan-tokens-*.json`` file in ``ml/data/``.
    output_path:
        Where to write the labeled output.  Defaults to
        ``ml/data/labeled-tokens-YYYY-MM-DD.json``.

    Returns
    -------
    tuple[pathlib.Path, int]
        (output_file_path, number_of_new_samples_added_to_master)
    """
    # Resolve input file
    if input_path is None:
        candidates = sorted(DATA_DIR.glob("basescan-tokens-*.json"), reverse=True)
        if not candidates:
            log.error(
                "No basescan-tokens-*.json file found in %s.\n"
                "  Run fetch-basescan-tokens.py first.",
                DATA_DIR,
            )
            sys.exit(1)
        input_path = candidates[0]
        log.info("Auto-detected input file: %s", input_path)
    input_path = pathlib.Path(input_path)

    if not input_path.exists():
        log.error("Input file not found: %s", input_path)
        sys.exit(1)

    # Load raw tokens
    try:
        with input_path.open() as fh:
            tokens: list[dict[str, Any]] = json.load(fh)
    except (json.JSONDecodeError, OSError) as exc:
        log.error("Failed to read %s: %s", input_path, exc)
        sys.exit(1)

    if not tokens:
        log.warning("Input file is empty: %s", input_path)
        return pathlib.Path(output_path or DATA_DIR / "labeled-tokens-empty.json"), 0

    log.info("Loaded %d token records from %s", len(tokens), input_path)

    # Apply labels
    labeled = label_dataset(tokens)

    # Determine output path
    if output_path is None:
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        output_path = DATA_DIR / f"labeled-tokens-{today}.json"
    output_path = pathlib.Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    with output_path.open("w") as fh:
        json.dump(labeled, fh, indent=2)
    log.info("✅ Labeled data written to %s", output_path)

    # Merge confirmed labels into master training set
    new_count = append_to_master(labeled)
    return output_path, new_count


# ---------------------------------------------------------------------------
# CLI entry point
# ---------------------------------------------------------------------------

def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Apply heuristic labels to raw Basescan token data for ML training."
    )
    parser.add_argument(
        "--input",
        default=None,
        help="Path to raw basescan-tokens-*.json (default: most recent file in ml/data/)",
    )
    parser.add_argument(
        "--output",
        default=None,
        help="Output path for labeled JSON (default: ml/data/labeled-tokens-YYYY-MM-DD.json)",
    )
    return parser.parse_args()


if __name__ == "__main__":
    args = _parse_args()
    run_labeler(input_path=args.input, output_path=args.output)
