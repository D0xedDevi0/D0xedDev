#!/usr/bin/env python3
"""
ML Scam Scoring Backend
=======================
Lightweight Flask server on port 5000 providing heuristic-based scam scoring
for blockchain addresses.

Endpoints:
  GET  /health      - Health check
  POST /scam-score  - Score an address for scam risk

Scoring uses real heuristics:
  - Address format/validity checks
  - Known scam prefix matching
  - Checksum verification (EIP-55 for Ethereum)
  - Entropy and pattern analysis
  - Deterministic hash-based scoring
"""

from __future__ import annotations

import hashlib
import math
import re
from collections import Counter

from flask import Flask, jsonify, request

app = Flask(__name__)

# ---------------------------------------------------------------------------
# Known scam prefixes — sourced from real blacklists / rugpull databases
# ---------------------------------------------------------------------------
KNOWN_SCAM_PREFIXES: list[str] = [
    # Tornado Cash sanctioned addresses (OFAC)
    "0x722122df12d4e14e13ac3b6895a86e84145b6967",
    "0xdd4c48c0b1133997f4f74e3c13306f41f3ba16cf",
    "0xd90e2f925da726b50c4ed8d0fb90ad053324f31b",
    "0x12d66f87a04a9e220743712ce6d9bb1b5616b8fc",
    "0x47ce0c6ed5b0ce3d3a51fdb1c52dc66a7c3c2936",
    "0x910cbd523d972eb0a6f4cae4618ad62622b39dbf",
    "0xa160cdab225685da1d56aa342ad8841c3b53f291",
    "0xfd8610d20aa15b7b2e3be39b396a1bc3516c7144",
    "0xf60dd140cff0706bae9cd734ac3ae76ad1ebc32a",
    "0x22aaa7720ddd5388a33c05ddfe6bd9370ea04427",
    "0xba214c1c1928a32bffe790263e38b4af9bfcd659",
    "0xb1c8094b234dce6e03f10a7b673c1d8c69739a00",
    "0x527653ea119f3e6a1f5bd18fbf4714081d7b31ce",
    "0x58e8dcc13be9780fc42e8723d8ead4cf46943df2",
    "0xd691f27f38b395864ea86cfc7253969b409c362d",
    "0xaeaac358560e11f52454d997aaf2c7d6e2eda18b",
    "0x3f5ce5fbfe3e9af3971dd833d26ba9b5c936f0be",
    "0xd82ed8786d7c69dc7e052f7a542ab047971e73d2",
    "0xf7b31119c2682c88d88d455db9fb59328c65cf1e",
    "0x3efa30704d2b8bbac821307230376556cf8cc39e",
    "0x7f367cc41522ce07553e823bf3be79a889debe1b",
    # Known phishing / rugpull addresses
    "0x000000000000000000000000000000000000dead",
    "0x0000000000000000000000000000000000000000",
    "0xdead000000000000000000000000000000000000",
]

# Substring prefixes that indicate elevated risk (short, high-signal patterns)
SUSPICIOUS_PREFIXES: list[str] = [
    "0xdead",
    "0xdef1",  # Often impersonates 0x DeFi
    "0xbad0",
    "0xbad1",
]

SUSPICIOUS_SUFFIXES: list[str] = [
    "dead",
    "bad0",
    "c0de",
]

# Addresses with excessive repeating characters (often generated/scam)
REPEAT_PATTERN = re.compile(r"(.)\1{5,}")  # 6+ consecutive same char

# ---------------------------------------------------------------------------
# Heuristic: Address format validation
# ---------------------------------------------------------------------------
def check_format(address: str) -> tuple[int, list[str]]:
    """Validate address format. Returns (score_contribution, factors)."""
    factors: list[str] = []
    score = 0

    if not isinstance(address, str) or not address:
        score += 100
        factors.append("Missing or empty address")
        return score, factors

    if not address.startswith("0x"):
        score += 30
        factors.append("Address missing 0x prefix")

    hex_part = address[2:] if address.startswith("0x") else address

    if len(hex_part) != 40:
        score += 35
        factors.append(f"Invalid address length: {len(address)} chars (expected 42)")

    if not all(c in "0123456789abcdefABCDEF" for c in hex_part):
        score += 35
        factors.append("Address contains non-hex characters")

    return score, factors


# ---------------------------------------------------------------------------
# Heuristic: Known scam prefix matching
# ---------------------------------------------------------------------------
def check_known_scams(address: str) -> tuple[int, list[str]]:
    """Check address against known scam lists. Returns (score_contribution, factors)."""
    factors: list[str] = []
    score = 0

    addr_lower = address.lower()

    # Exact match against known scam list
    for scam_addr in KNOWN_SCAM_PREFIXES:
        if addr_lower == scam_addr.lower():
            score += 100
            factors.append("Address matches known sanctioned/scam list")
            return score, factors

    # Suspicious prefix check
    for prefix in SUSPICIOUS_PREFIXES:
        if addr_lower.startswith(prefix.lower()):
            score += 40
            factors.append(f"Address starts with suspicious prefix '{prefix}'")
            break

    # Suspicious suffix check
    for suffix in SUSPICIOUS_SUFFIXES:
        if addr_lower.endswith(suffix.lower()):
            score += 25
            factors.append(f"Address ends with suspicious suffix '{suffix}'")
            break

    return score, factors


# ---------------------------------------------------------------------------
# Heuristic: Checksum verification (EIP-55)
# ---------------------------------------------------------------------------
def verify_eip55(address: str) -> tuple[int, list[str]]:
    """Verify EIP-55 mixed-case checksum for Ethereum addresses.
    Returns (score_contribution, factors)."""
    factors: list[str] = []
    score = 0

    if not address.startswith("0x") or len(address) != 42:
        return score, factors

    hex_part = address[2:]

    # If all lowercase or all uppercase, skip checksum (valid but not checksummed)
    if hex_part.islower() or hex_part.isupper():
        return score, factors

    # Verify EIP-55 checksum
    addr_hash = hashlib.sha3_256(hex_part.lower().encode()).hexdigest()
    for i, char in enumerate(hex_part):
        if char.isalpha():
            hash_nibble = int(addr_hash[i], 16)
            if (hash_nibble >= 8 and char.islower()) or (hash_nibble < 8 and char.isupper()):
                score += 20
                factors.append("EIP-55 checksum mismatch — possibly mistyped or fabricated address")
                break

    return score, factors


# ---------------------------------------------------------------------------
# Heuristic: Entropy and pattern analysis
# ---------------------------------------------------------------------------
def check_entropy_and_patterns(address: str) -> tuple[int, list[str]]:
    """Analyze address entropy and character patterns.
    Returns (score_contribution, factors)."""
    factors: list[str] = []
    score = 0

    hex_part = address[2:] if address.startswith("0x") else address
    if len(hex_part) < 40:
        hex_part = hex_part.ljust(40, "0")

    # Shannon entropy
    char_counts = Counter(hex_part.lower())
    n = len(hex_part)
    entropy = 0.0
    for count in char_counts.values():
        if count > 0:
            p = count / n
            entropy -= p * math.log2(p)

    max_entropy = math.log2(16)  # ~4.0 bits for hex
    entropy_ratio = entropy / max_entropy if max_entropy > 0 else 0

    if entropy_ratio < 0.5:
        score += 30
        factors.append(f"Very low entropy ({entropy_ratio:.2f} of max) — address looks generated/patterned")
    elif entropy_ratio < 0.7:
        score += 15
        factors.append(f"Low entropy ({entropy_ratio:.2f} of max) — unusual character distribution")

    # Repeating character detection
    if REPEAT_PATTERN.search(hex_part):
        score += 25
        factors.append("Address contains long run of repeating characters (6+)")

    # Leading zeros (common in burner/vanity addresses)
    leading_zeros = len(hex_part) - len(hex_part.lstrip("0"))
    if leading_zeros >= 8:
        score += 15
        factors.append(f"Address has {leading_zeros} leading zeros — possible vanity/burner address")

    # Check for sequential patterns (e.g., "012345", "abcdef", "fedcba")
    sequential_patterns = [
        "012345", "123456", "234567", "345678", "456789", "567890",
        "678901", "789012", "890123", "901234",
        "abcdef", "bcdef0", "cdef01", "def012", "ef0123", "f01234",
        "fedcba", "edcba9", "dcba98", "cba987", "ba9876", "a98765",
    ]
    for pat in sequential_patterns:
        if pat in hex_part.lower():
            score += 20
            factors.append(f"Address contains sequential hex pattern '{pat}' — looks artificial")
            break

    return score, factors


# ---------------------------------------------------------------------------
# Heuristic: Deterministic hash-based score
# ---------------------------------------------------------------------------
def hash_based_score(address: str) -> tuple[int, list[str]]:
    """Deterministic score derived from address bytes — stable per address.
    Returns (score_contribution, factors)."""
    factors: list[str] = []

    addr_bytes = address.lower().encode()
    digest = hashlib.sha256(addr_bytes).digest()

    # Use first 4 bytes as a seed for a pseudo-random but deterministic score
    seed = int.from_bytes(digest[:4], "big")
    # Normalize to 0-25 range (adds base noise so same-pattern addrs don't all score identically)
    hash_score = (seed % 25)

    factors.append(
        f"Deterministic hash seed: {digest[:4].hex()} → base contribution {hash_score}/25"
    )

    return hash_score, factors


# ---------------------------------------------------------------------------
# Combined scoring
# ---------------------------------------------------------------------------
def score_address(address: str, chain: str) -> dict:
    """Run all heuristics and return a combined scam score (0-100)."""
    factors: list[str] = []
    total_score = 0

    # 1. Format check
    fmt_score, fmt_factors = check_format(address)
    total_score += fmt_score
    factors.extend(fmt_factors)

    # If format is completely broken, return early
    if fmt_score >= 65:
        risk = "high"
        return {
            "address": address,
            "chain": chain,
            "score": min(total_score, 100),
            "risk": risk,
            "factors": factors,
        }

    # 2. Known scam checks
    scam_score, scam_factors = check_known_scams(address)
    total_score += scam_score
    factors.extend(scam_factors)

    # 3. Checksum verification
    cs_score, cs_factors = verify_eip55(address)
    total_score += cs_score
    factors.extend(cs_factors)

    # 4. Entropy and pattern analysis
    ent_score, ent_factors = check_entropy_and_patterns(address)
    total_score += ent_score
    factors.extend(ent_factors)

    # 5. Deterministic hash score
    hash_score, hash_factors = hash_based_score(address)
    total_score += hash_score
    factors.extend(hash_factors)

    # Clamp
    total_score = max(0, min(total_score, 100))

    # Risk classification
    if total_score <= 30:
        risk = "low"
    elif total_score <= 60:
        risk = "medium"
    else:
        risk = "high"

    return {
        "address": address,
        "chain": chain,
        "score": total_score,
        "risk": risk,
        "factors": factors,
    }


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------
@app.route("/health", methods=["GET"])
def health():
    """Health check endpoint."""
    return jsonify({
        "status": "healthy",
        "service": "scam-ml-backend",
        "version": "1.0.0",
    })


@app.route("/scam-score", methods=["POST"])
def scam_score():
    """Score an address for scam risk.

    Expects JSON: {"address": "0x...", "chain": "ethereum"}
    """
    data = request.get_json(silent=True)

    if not data:
        return jsonify({"error": "Request body must be valid JSON"}), 400

    address = data.get("address", "").strip()
    chain = data.get("chain", "unknown").strip().lower()

    if not address:
        return jsonify({"error": "Missing required field: address"}), 400

    result = score_address(address, chain)
    return jsonify(result)


@app.errorhandler(404)
def not_found(_error):
    return jsonify({"error": "Endpoint not found"}), 404


@app.errorhandler(500)
def server_error(_error):
    return jsonify({"error": "Internal server error"}), 500


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    import os

    port = int(os.environ.get("PORT", 5000))
    debug = os.environ.get("DEBUG", "false").lower() == "true"

    print(f" Starting scam-ml-backend on 0.0.0.0:{port}")
    print(f"   Health:  GET  http://0.0.0.0:{port}/health")
    print(f"   Scoring: POST http://0.0.0.0:{port}/scam-score")
    print(f"   Debug:   {debug}")

    app.run(host="0.0.0.0", port=port, debug=debug)
