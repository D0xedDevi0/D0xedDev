"""
ml/scripts/run-data-pipeline.py
--------------------------------
Orchestrator for the Basescan ML training-data pipeline.

Pipeline steps
--------------
1. Fetch recent ERC-20 token data from Basescan  (fetch-basescan-tokens.py)
2. Apply heuristic scam labels                    (label-tokens.py)
3. Merge labeled data into master training set     (dedup by contract_address)
4. Print summary statistics
5. Optionally trigger model retrain               (--retrain flag)

Usage::

    # Daily data collection only (1 AM PM2 cron):
    python3 ml/scripts/run-data-pipeline.py

    # Data collection + immediate retrain:
    python3 ml/scripts/run-data-pipeline.py --retrain

    # Limit tokens fetched (faster for testing):
    python3 ml/scripts/run-data-pipeline.py --max-tokens 50

    # Use a pre-fetched raw file (skip the Basescan API call):
    python3 ml/scripts/run-data-pipeline.py --raw-file ml/data/basescan-tokens-2024-01-15.json
"""

from __future__ import annotations

import argparse
import json
import logging
import pathlib
import subprocess
import sys
from datetime import datetime, timezone

# ---------------------------------------------------------------------------
# Setup
# ---------------------------------------------------------------------------

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
DATA_DIR = REPO_ROOT / "ml" / "data"
TRAINING_SAMPLES_PATH = DATA_DIR / "training-samples.json"

logging.basicConfig(
    level=logging.INFO,
    format="[pipeline] %(levelname)s %(message)s",
)
log = logging.getLogger(__name__)

# Paths to sibling scripts
_SCRIPTS_DIR = pathlib.Path(__file__).resolve().parent
FETCH_SCRIPT = _SCRIPTS_DIR / "fetch-basescan-tokens.py"
LABEL_SCRIPT = _SCRIPTS_DIR / "label-tokens.py"


# ---------------------------------------------------------------------------
# Summary helpers
# ---------------------------------------------------------------------------

def _count_training_samples() -> dict[str, int]:
    """Return label distribution from the master training-samples.json file."""
    if not TRAINING_SAMPLES_PATH.exists():
        return {"total": 0, "scam": 0, "legit": 0}
    try:
        with TRAINING_SAMPLES_PATH.open() as fh:
            samples: list[dict] = json.load(fh)
    except (json.JSONDecodeError, OSError):
        return {"total": 0, "scam": 0, "legit": 0}

    total = len(samples)
    scam = sum(1 for s in samples if s.get("is_scam") == 1)
    legit = sum(1 for s in samples if s.get("is_scam") == 0)
    return {"total": total, "scam": scam, "legit": legit}


def _print_summary(stats_before: dict[str, int], stats_after: dict[str, int]) -> None:
    new_total = stats_after["total"] - stats_before["total"]
    print("\n" + "=" * 60)
    print("  D0XEDDEV — Basescan Data Pipeline Summary")
    print("=" * 60)
    print(f"  Run completed at : {datetime.now(timezone.utc).isoformat()}")
    print(f"  New samples added: {new_total}")
    print(f"  Master dataset   : {stats_after['total']} total samples")
    print(f"    ├─ Scam        : {stats_after['scam']}")
    print(f"    └─ Legit       : {stats_after['legit']}")
    if stats_after["total"] > 0:
        scam_pct = stats_after["scam"] / stats_after["total"] * 100
        legit_pct = stats_after["legit"] / stats_after["total"] * 100
        print(f"  Label balance    : {scam_pct:.1f}% scam / {legit_pct:.1f}% legit")
    print("=" * 60)


# ---------------------------------------------------------------------------
# Pipeline steps
# ---------------------------------------------------------------------------

def _find_latest_basescan_tokens_file() -> pathlib.Path | None:
    """Return the most recent existing basescan-tokens-*.json file, or None."""
    candidates = sorted(DATA_DIR.glob("basescan-tokens-*.json"), reverse=True)
    return candidates[0] if candidates else None


def step_fetch(max_tokens: int) -> pathlib.Path | None:
    """Run the Basescan fetcher and return the path to the raw output file.

    Returns None if the fetch fails *and* no existing fallback file is found.
    A Basescan API failure will not abort the pipeline when a recent file
    is already present in ml/data/ — the labeler will reprocess it.
    """
    log.info("Step 1/3 — Fetching Basescan token data (max %d tokens) …", max_tokens)
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    output_path = DATA_DIR / f"basescan-tokens-{today}.json"
    DATA_DIR.mkdir(parents=True, exist_ok=True)

    cmd = [
        sys.executable,
        str(FETCH_SCRIPT),
        "--max-tokens", str(max_tokens),
        "--output", str(output_path),
    ]
    result = subprocess.run(cmd, check=False)
    if result.returncode != 0:
        log.error(
            "Basescan fetcher exited with code %d — looking for a fallback file …",
            result.returncode,
        )
        fallback = _find_latest_basescan_tokens_file()
        if fallback:
            log.warning(
                "Basescan fetch failed; continuing with most recent existing file: %s",
                fallback,
            )
            return fallback
        log.error(
            "No fallback basescan-tokens-*.json file found in %s. "
            "Pipeline cannot continue without token data.",
            DATA_DIR,
        )
        return None
    return output_path


def step_label(raw_file: pathlib.Path) -> pathlib.Path:
    """Run the labeler on the raw file and return the labeled output path."""
    log.info("Step 2/3 — Applying heuristic labels …")
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    labeled_path = DATA_DIR / f"labeled-tokens-{today}.json"

    cmd = [
        sys.executable,
        str(LABEL_SCRIPT),
        "--input", str(raw_file),
        "--output", str(labeled_path),
    ]
    result = subprocess.run(cmd, check=False)
    if result.returncode != 0:
        log.error("Labeler exited with code %d", result.returncode)
        sys.exit(result.returncode)
    return labeled_path


def step_retrain() -> None:
    """Trigger the ML model retrain pipeline."""
    log.info("Step 4/4 — Triggering model retrain …")
    cmd = [sys.executable, "-m", "ml.pipelines.retrain"]
    result = subprocess.run(cmd, cwd=str(REPO_ROOT), check=False)
    if result.returncode != 0:
        log.warning(
            "Retrain exited with code %d.  The training-samples.json update was "
            "still committed — re-run 'python -m ml.pipelines.retrain' manually.",
            result.returncode,
        )
    else:
        log.info("✅ Model retrain complete.")


# ---------------------------------------------------------------------------
# Main orchestrator
# ---------------------------------------------------------------------------

def run_pipeline(
    max_tokens: int = 200,
    raw_file: str | pathlib.Path | None = None,
    retrain: bool = False,
) -> None:
    """Run the full data pipeline.

    Parameters
    ----------
    max_tokens:
        Maximum number of tokens to fetch from Basescan (ignored when
        ``raw_file`` is provided).
    raw_file:
        Path to a pre-fetched raw JSON file.  When provided, skips Step 1.
    retrain:
        If True, trigger a model retrain after merging new data.
    """
    log.info("Starting D0XEDDEV Basescan data pipeline …")
    stats_before = _count_training_samples()

    # Step 1: Fetch (unless a pre-fetched file is supplied)
    if raw_file is not None:
        raw_path = pathlib.Path(raw_file)
        if not raw_path.exists():
            log.error("Raw file not found: %s", raw_path)
            sys.exit(1)
        log.info("Step 1/3 — Skipping fetch, using pre-fetched file: %s", raw_path)
    else:
        raw_path = step_fetch(max_tokens)
        if raw_path is None:
            log.error(
                "Pipeline aborted: Basescan fetch failed and no fallback data is available."
            )
            sys.exit(1)

    # Step 2: Label
    step_label(raw_path)

    # Step 3: Summary (the labeler already merged into training-samples.json)
    log.info("Step 3/3 — Computing summary statistics …")
    stats_after = _count_training_samples()
    _print_summary(stats_before, stats_after)

    # Step 4 (optional): Retrain
    if retrain:
        step_retrain()
    else:
        log.info("Retrain skipped (pass --retrain to trigger immediately).")

    log.info("Pipeline complete.")


# ---------------------------------------------------------------------------
# CLI entry point
# ---------------------------------------------------------------------------

def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Run the D0XEDDEV Basescan training-data pipeline:\n"
            "  1. Fetch ERC-20 token data from Basescan\n"
            "  2. Apply heuristic scam labels\n"
            "  3. Merge into master training dataset\n"
            "  4. (Optional) Retrain the ML model"
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument(
        "--max-tokens",
        type=int,
        default=200,
        help="Maximum number of tokens to fetch per run (default: 200, hard cap: 200)",
    )
    parser.add_argument(
        "--raw-file",
        default=None,
        help="Skip the Basescan fetch and use this pre-downloaded raw JSON file.",
    )
    parser.add_argument(
        "--retrain",
        action="store_true",
        help="Trigger an immediate model retrain after merging new data.",
    )
    return parser.parse_args()


if __name__ == "__main__":
    args = _parse_args()
    run_pipeline(
        max_tokens=args.max_tokens,
        raw_file=args.raw_file,
        retrain=args.retrain,
    )
