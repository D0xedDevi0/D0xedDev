#!/usr/bin/env python3
"""Helixa agent update via SIWA — zero deps (openssl + hashlib)."""
import json, os, subprocess, sys, tempfile, time
import urllib.request, ssl

API = "https://api.helixa.xyz/api/v2"

def keccak256(data: bytes) -> bytes:
    r = subprocess.run(["openssl","dgst","-keccak-256","-binary"], input=data, capture_output=True)
    return r.stdout

def key_to_pem(hex_key: str) -> str:
    key = hex_key.replace("0x","")
    kb = bytes.fromhex(key)
    import base64
    der = bytes.fromhex("302e0201010420") + kb + bytes.fromhex("a00706052b8104000a")
    b64 = base64.b64encode(der).decode()
    lines = [b64[i:i+64] for i in range(0, len(b64), 64)]
    return "-----BEGIN EC PRIVATE KEY-----\n"+"\n".join(lines)+"\n-----END EC PRIVATE KEY-----\n"

def get_address(hex_key: str) -> str:
    pem = key_to_pem(hex_key)
    with tempfile.NamedTemporaryFile(mode="w", suffix=".pem", delete=False) as f:
        f.write(pem); pp = f.name
    try:
        r = subprocess.run(["openssl","ec","-pubout","-in",pp], capture_output=True, text=True)
        with tempfile.NamedTemporaryFile(mode="w", suffix=".pem", delete=False) as f2:
            f2.write(r.stdout); pp2= f2.name
        r2 = subprocess.run(["openssl","ec","-pubin","-in",pp2,"-text","-noout"], capture_output=True, text=True)
        os.unlink(pp2)
        text = r2.stdout.replace(":","").replace(" ","").replace("\n","").replace("\t","")
        idx = text.find("pub04")
        if idx < 0:
            raise RuntimeError(f"Cannot parse pubkey: {r2.stdout[:200]}")
        hex_str = text[idx+5:idx+5+128]
        pub = bytes.fromhex("04"+hex_str)
        h = keccak256(pub[1:])
        return "0x"+h[-20:].hex()
    finally:
        os.unlink(pp)

def ecdsa_sign(hex_key: str, msg_hash: bytes) -> bytes:
    pem = key_to_pem(hex_key)
    with tempfile.NamedTemporaryFile(mode="w", suffix=".pem", delete=False) as f:
        f.write(pem); pp = f.name
    with tempfile.NamedTemporaryFile(suffix=".bin", delete=False) as hf:
        hf.write(msg_hash); hp = hf.name
    try:
        r = subprocess.run(["openssl","pkeyutl","-sign","-inkey",pp,"-rawin","-in",hp], capture_output=True)
        sig = r.stdout
        if sig[0] != 0x30:
            raise RuntimeError(f"Not DER: {sig[:4].hex()}")
        rlen = sig[3]
        r_val = sig[4:4+rlen]
        off = 4+rlen
        slen = sig[off+1]
        s_val = sig[off+2:off+2+slen]
        r_val = r_val[-32:].rjust(32, b'\x00')
        s_val = s_val[-32:].rjust(32, b'\x00')
        return r_val + s_val + bytes([27])
    finally:
        os.unlink(pp); os.unlink(hp)

def siwa_auth(pk: str) -> str:
    """Returns 'Bearer <addr>:<ts_ms>:<sig_hex>' for Helixa SIWA."""
    addr = get_address(pk)
    ts = int(time.time() * 1000)
    msg = f"Sign-In With Agent: api.helixa.xyz wants you to sign in with your wallet {addr} at {ts}"
    # EIP-191: \x19Ethereum Signed Message:\n<len><msg>
    prefix = f"\x19Ethereum Signed Message:\n{len(msg)}{msg}"
    msg_hash = keccak256(prefix.encode())
    sig = ecdsa_sign(pk, msg_hash)
    sig_hex = "0x" + sig.hex()
    return f"Bearer {addr}:{ts}:{sig_hex}"

def main():
    if len(sys.argv) < 3:
        print("Usage: python3 siwa-update.py <agentId> <payload.json>")
        sys.exit(2)

    agent_id = sys.argv[1]
    payload_file = sys.argv[2]
    key_file = os.environ.get("KEY_FILE", "/opt/data/D0XEDDEV/.agent_fresh_wallet.json")

    with open(key_file) as f:
        pk = json.load(f)["privateKey"]
    with open(payload_file) as f:
        body = json.load(f)

    auth = siwa_auth(pk)
    resource = f"{API}/agent/{agent_id}/update"

    print(f"🔑 Auth: {auth[:50]}...")
    print(f"📤 POST {resource}")

    headers = {"Content-Type": "application/json", "Authorization": auth}
    req = urllib.request.Request(resource, data=json.dumps(body).encode(), headers=headers, method="POST")
    ctx = ssl.create_default_context()
    try:
        with urllib.request.urlopen(req, context=ctx) as resp:
            result = json.loads(resp.read())
            print(f"✅ Updated! HTTP {resp.status}")
            print(json.dumps(result, indent=2))
    except urllib.error.HTTPError as e:
        body_err = e.read().decode()[:800]
        print(f"❌ HTTP {e.code}: {body_err}")
        raise

if __name__ == "__main__":
    main()