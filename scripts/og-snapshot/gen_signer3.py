import os, json, secrets
from eth_keys import keys
from eth_utils import keccak
priv = secrets.token_bytes(32)
pk = keys.PrivateKey(priv)
addr = pk.public_key.to_checksum_address()
sec_path = os.path.join(os.path.dirname(__file__), "signer3.secret.json")
with open(sec_path, "w") as f:
    json.dump({"address": addr, "WARNING": "SECURE THIS OFFLINE. Delete after Safe deploy + key backed up.", "pk_hex": "0x"+priv.hex()}, f)
os.chmod(sec_path, 0o600)
print("ADDRESS", addr)
print("SECRET_FILE", sec_path)
print("NOTE: private key in file only, never printed to chat.")
