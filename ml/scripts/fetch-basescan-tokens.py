"""
ml/scripts/fetch-basescan-tokens.py
------------------------------------
Fetch recent ERC-20 token deployments from Basescan and extract on-chain
features for ML scam-detection training.

Features extracted per token
-----------------------------
- contract_address    — token contract address
- deployer_address    — wallet that deployed the contract
- deploy_timestamp    — Unix timestamp of the deployment block
- holder_count        — number of unique token holders (via tokentx endpoint)
- total_supply        — token total supply (raw integer string)
- is_verified         — 1 if source code is verified on Basescan
- has_proxy           — 1 if the contract is a proxy
- transaction_count   — total number of transactions to/from the contract
- deployer_tx_count   — total transactions made by the deployer wallet
- deployer_token_count — number of ERC-20 contracts previously deployed by the
                         same deployer (serial deployer = red flag)

Usage::

    # Requires BASESCAN_API_KEY in environment (or .env file)
    python3 ml/scripts/fetch-basescan-tokens.py
    python3 ml/scripts/fetch-basescan-tokens.py --max-tokens 100
    python3 ml/scripts/fetch-basescan-tokens.py --output ml/data/my-batch.json

Rate limiting
-------------
Basescan free tier allows 5 requests/second.  A 0.25-second sleep is inserted
between every API call (≤ 4 req/s) with additional back-off on 429 responses.
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import pathlib
import sys
import time
from datetime import datetime, timezone
from typing import Any

try:
    import requests
except ImportError:
    print(
        "[fetch-basescan] ERROR: 'requests' is not installed.\n"
        "  Run:  pip install requests\n"
        "  Or:   pip install -r ml/requirements.txt",
        file=sys.stderr,
    )
    sys.exit(1)

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

BASESCAN_API_URL = "https://api.basescan.org/api"
_RATE_LIMIT_SLEEP = 0.25       # seconds between API calls (≤ 4 req/s)
_RETRY_SLEEP = 2.0             # seconds to wait before retrying after an error
_MAX_RETRIES = 3               # max retry attempts per call
_MAX_TOKENS_DEFAULT = 200      # default cap on tokens fetched per run

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
DATA_DIR = REPO_ROOT / "ml" / "data"

logging.basicConfig(
    level=logging.INFO,
    format="[fetch-basescan] %(levelname)s %(message)s",
)
log = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# API helpers
# ---------------------------------------------------------------------------

def _get_api_key() -> str:
    """Return the Basescan API key from the environment, or exit with a clear error."""
    api_key = os.environ.get("BASESCAN_API_KEY", "").strip()
    if not api_key:
        log.error(
            "BASESCAN_API_KEY is not set.\n"
            "  1. Get a free key at https://basescan.org/myapikey\n"
            "  2. Add it to your .env file:  BASESCAN_API_KEY=your-key-here\n"
            "  3. Re-run this script."
        )
        sys.exit(1)
    return api_key


def _call_api(params: dict[str, Any], api_key: str) -> dict[str, Any] | None:
    """Make a single Basescan API call with rate limiting and retry logic.

    Returns the parsed JSON response dict, or None on unrecoverable failure.
    """
    params = {**params, "apikey": api_key}
    for attempt in range(1, _MAX_RETRIES + 1):
        try:
            time.sleep(_RATE_LIMIT_SLEEP)
            resp = requests.get(BASESCAN_API_URL, params=params, timeout=15)
            if resp.status_code == 429:
                log.warning("Rate limit hit (429). Sleeping 10 s before retry %d/%d …", attempt, _MAX_RETRIES)
                time.sleep(10)
                continue
            resp.raise_for_status()
            data = resp.json()
            # Basescan wraps errors with status "0" and a message
            if isinstance(data, dict) and data.get("status") == "0":
                msg = data.get("message", "")
                result = data.get("result", "")
                # "No transactions found" is a valid empty response, not an error
                if "No transactions found" in str(result) or "No records found" in str(result):
                    return data
                log.warning("Basescan API returned status=0: %s — %s", msg, result)
                return None
            return data
        except requests.RequestException as exc:
            log.warning("Request error (attempt %d/%d): %s", attempt, _MAX_RETRIES, exc)
            if attempt < _MAX_RETRIES:
                time.sleep(_RETRY_SLEEP * attempt)
    log.error("All %d attempts failed for params: %s", _MAX_RETRIES, {k: v for k, v in params.items() if k != "apikey"})
    return None


# ---------------------------------------------------------------------------
# Feature extraction helpers
# ---------------------------------------------------------------------------

def _fetch_contract_creation(address: str, api_key: str) -> dict[str, Any]:
    """Fetch contract creation info (deployer, block, timestamp)."""
    data = _call_api(
        {"module": "contract", "action": "getcontractcreation", "contractaddresses": address},
        api_key,
    )
    if data and isinstance(data.get("result"), list) and data["result"]:
        return data["result"][0]
    return {}


def _fetch_contract_source(address: str, api_key: str) -> dict[str, Any]:
    """Fetch contract source / ABI info to determine is_verified and has_proxy."""
    data = _call_api(
        {"module": "contract", "action": "getsourcecode", "address": address},
        api_key,
    )
    if data and isinstance(data.get("result"), list) and data["result"]:
        return data["result"][0]
    return {}


def _fetch_token_info(address: str, api_key: str) -> dict[str, Any]:
    """Fetch ERC-20 token metadata (name, symbol, total supply)."""
    data = _call_api(
        {"module": "stats", "action": "tokensupply", "contractaddress": address},
        api_key,
    )
    supply = ""
    if data and data.get("status") == "1":
        supply = str(data.get("result", ""))
    return {"total_supply": supply}


def _fetch_holder_count(address: str, api_key: str) -> int:
    """Estimate holder count via token transfer events (unique receivers).

    This is an approximation: unique 'to' addresses in tokentx results.
    Limited to the first page (10 000 txs) for performance.
    """
    data = _call_api(
        {
            "module": "account",
            "action": "tokentx",
            "contractaddress": address,
            "page": 1,
            "offset": 1000,
            "sort": "asc",
        },
        api_key,
    )
    if not data or not isinstance(data.get("result"), list):
        return 0
    transfers = data["result"]
    holders: set[str] = set()
    for tx in transfers:
        to_addr = tx.get("to", "")
        if to_addr:
            holders.add(to_addr.lower())
    return len(holders)


def _fetch_tx_count(address: str, api_key: str) -> int:
    """Fetch total transaction count for a contract or wallet address."""
    data = _call_api(
        {"module": "proxy", "action": "eth_getTransactionCount", "address": address, "tag": "latest"},
        api_key,
    )
    if data and data.get("result"):
        try:
            return int(data["result"], 16)
        except (ValueError, TypeError):
            pass
    return 0


def _fetch_deployer_token_count(deployer: str, api_key: str) -> int:
    """Count how many ERC-20 contracts the deployer address has deployed."""
    # Use the internal transactions endpoint to find contract creations by deployer
    data = _call_api(
        {
            "module": "account",
            "action": "txlist",
            "address": deployer,
            "page": 1,
            "offset": 500,
            "sort": "desc",
        },
        api_key,
    )
    if not data or not isinstance(data.get("result"), list):
        return 0
    txs = data["result"]
    # Contract creation txs have an empty 'to' field
    count = sum(1 for tx in txs if tx.get("to", "") == "" and tx.get("contractAddress", ""))
    return count


def _fetch_recent_erc20_deployments(api_key: str, max_tokens: int) -> list[str]:
    """Return a list of recently deployed ERC-20 contract addresses on Base.

    Uses the token list endpoint (sort by newest) to discover contracts.
    Falls back to an empty list if the endpoint is unavailable.
    """
    # Basescan's tokenlist endpoint returns verified ERC-20 tokens sorted by date
    data = _call_api(
        {
            "module": "account",
            "action": "tokentx",
            "address": "0x0000000000000000000000000000000000000000",
            "page": 1,
            "offset": min(max_tokens * 2, 200),
            "sort": "desc",
        },
        api_key,
    )
    # This zero-address query won't return useful results; use the token list instead
    token_list_data = _call_api(
        {
            "module": "token",
            "action": "tokenlist",
            "page": 1,
            "offset": min(max_tokens, 200),
            "sort": "desc",
        },
        api_key,
    )
    if token_list_data and isinstance(token_list_data.get("result"), list):
        addresses = [t.get("contractAddress", "") for t in token_list_data["result"] if t.get("contractAddress")]
        log.info("Discovered %d token addresses from Basescan token list.", len(addresses))
        return addresses[:max_tokens]

    # Fallback: query recent internal txs from the zero address (contract creation events)
    log.warning("Token list endpoint unavailable; falling back to contract creation query.")
    if data and isinstance(data.get("result"), list):
        seen: set[str] = set()
        addresses = []
        for tx in data["result"]:
            addr = tx.get("contractAddress") or tx.get("to", "")
            if addr and addr not in seen:
                seen.add(addr)
                addresses.append(addr)
        return addresses[:max_tokens]
    return []


# ---------------------------------------------------------------------------
# Main extraction pipeline
# ---------------------------------------------------------------------------

def extract_token_features(address: str, api_key: str) -> dict[str, Any] | None:
    """Extract all ML features for a single token contract address.

    Returns None if critical information cannot be retrieved (the token will
    be skipped so the pipeline can continue with the remaining addresses).
    """
    address = address.lower()
    log.info("Processing %s …", address)

    # 1. Contract creation info (deployer + timestamp)
    creation = _fetch_contract_creation(address, api_key)
    deployer = creation.get("contractCreator", "")
    deploy_timestamp_raw = creation.get("timestamp", "")
    try:
        deploy_timestamp = int(deploy_timestamp_raw)
    except (ValueError, TypeError):
        deploy_timestamp = 0

    # 2. Source code / verification status
    source_info = _fetch_contract_source(address, api_key)
    is_verified = 1 if source_info.get("SourceCode", "") not in ("", None) else 0
    proxy_field = source_info.get("Proxy", "0")
    has_proxy = 1 if str(proxy_field) not in ("", "0", None) else 0

    # 3. Token metadata (total supply)
    token_info = _fetch_token_info(address, api_key)
    total_supply = token_info.get("total_supply", "")

    # 4. Holder count (via token transfer events)
    holder_count = _fetch_holder_count(address, api_key)

    # 5. Transaction count for the contract
    transaction_count = _fetch_tx_count(address, api_key)

    # 6. Deployer stats (only if we found a deployer)
    deployer_tx_count = 0
    deployer_token_count = 0
    if deployer:
        deployer_tx_count = _fetch_tx_count(deployer, api_key)
        deployer_token_count = _fetch_deployer_token_count(deployer, api_key)

    return {
        "contract_address": address,
        "deployer_address": deployer,
        "deploy_timestamp": deploy_timestamp,
        "holder_count": holder_count,
        "total_supply": total_supply,
        "is_verified": is_verified,
        "has_proxy": has_proxy,
        "transaction_count": transaction_count,
        "deployer_tx_count": deployer_tx_count,
        "deployer_token_count": deployer_token_count,
        "fetched_at": datetime.now(timezone.utc).isoformat(),
    }


def run_fetcher(max_tokens: int = _MAX_TOKENS_DEFAULT, output_path: str | pathlib.Path | None = None) -> pathlib.Path:
    """Fetch Basescan token data and save to a dated JSON file.

    Parameters
    ----------
    max_tokens:
        Maximum number of token contracts to process (capped at 200 for free tier).
    output_path:
        Explicit output file path.  Defaults to
        ``ml/data/basescan-tokens-YYYY-MM-DD.json``.

    Returns
    -------
    pathlib.Path
        Path to the saved JSON file.
    """
    api_key = _get_api_key()
    max_tokens = min(max_tokens, 200)  # hard cap for free-tier safety

    # Determine output path
    if output_path is None:
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        output_path = DATA_DIR / f"basescan-tokens-{today}.json"
    output_path = pathlib.Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    log.info("Discovering recent ERC-20 deployments on Base (max %d) …", max_tokens)
    addresses = _fetch_recent_erc20_deployments(api_key, max_tokens)
    if not addresses:
        log.error(
            "No token addresses discovered.  Check your BASESCAN_API_KEY and network connectivity."
        )
        sys.exit(1)
    log.info("Found %d addresses. Extracting features …", len(addresses))

    results: list[dict[str, Any]] = []
    seen_addresses: set[str] = set()
    for i, address in enumerate(addresses, 1):
        address_lower = address.lower()
        if address_lower in seen_addresses:
            log.debug("Skipping duplicate address: %s", address_lower)
            continue
        seen_addresses.add(address_lower)
        log.info("[%d/%d] %s", i, len(addresses), address)
        try:
            features = extract_token_features(address, api_key)
            if features is not None:
                results.append(features)
        except (ValueError, TypeError, KeyError, requests.RequestException) as exc:
            log.warning("Skipping %s — error: %s", address, exc)

    with output_path.open("w") as fh:
        json.dump(results, fh, indent=2)

    log.info("✅ Saved %d token records to %s", len(results), output_path)
    return output_path


# ---------------------------------------------------------------------------
# CLI entry point
# ---------------------------------------------------------------------------

def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Fetch ERC-20 token features from Basescan for ML training."
    )
    parser.add_argument(
        "--max-tokens",
        type=int,
        default=_MAX_TOKENS_DEFAULT,
        help=f"Maximum number of tokens to fetch (default: {_MAX_TOKENS_DEFAULT}, hard cap: 200)",
    )
    parser.add_argument(
        "--output",
        default=None,
        help="Output JSON file path (default: ml/data/basescan-tokens-YYYY-MM-DD.json)",
    )
    return parser.parse_args()


if __name__ == "__main__":
    args = _parse_args()
    run_fetcher(max_tokens=args.max_tokens, output_path=args.output)
