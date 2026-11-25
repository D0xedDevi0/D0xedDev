"""Generate a fresh Safe signer 3 and write it OUTSIDE the repository.

The previous version wrote signer3.secret.json next to this script, which is how a
private key ended up committed in 4b653fae. Default output is now the operator
secret store; writing anywhere inside this git work tree aborts.
"""
import json
import os
import secrets
import subprocess

from eth_keys import keys

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DEFAULT_OUT = os.environ.get("SAFE_SIGNER3_OUT",
                             "/opt/data/.secrets/vault-signer3.secret.json")


def main() -> int:
    priv = secrets.token_bytes(32)
    pk = keys.PrivateKey(priv)
    addr = pk.public_key.to_checksum_address()

    out = os.path.abspath(DEFAULT_OUT)
    if out.startswith(REPO + os.sep):
        raise SystemExit(f"refusing to write a private key inside the repo: {out}")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w") as f:
        json.dump({"address": addr,
                   "WARNING": "Operator secret store only. Never commit. Back up offline.",
                   "pk_hex": "0x" + priv.hex()}, f)
    os.chmod(out, 0o600)

    # prove it is untracked before anyone can stage it
    tracked = subprocess.run(["git", "-C", REPO, "ls-files", "--error-unmatch", out],
                             capture_output=True).returncode == 0
    print("ADDRESS", addr)
    print("SECRET_FILE", out)
    print("TRACKED_BY_GIT", tracked)
    print("NOTE: key never printed; update scripts/og-snapshot/vault-signers.json owners list.")
    return 1 if tracked else 0


if __name__ == "__main__":
    raise SystemExit(main())
