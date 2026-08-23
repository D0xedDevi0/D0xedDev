import json, subprocess

RPC = "https://mainnet.base.org"
def run(cmd):
    r = subprocess.run(cmd, shell=True, capture_output=True, text=True)
    return r.stdout

# Check the 2a11d0b0 account's recent tx count / is it a known agent pattern
trader = "0x2a11d0b00ed3fbcc4ab6d1549d07158aa65508cb"
# Check token/nonce/name via tx count
nc = run(f"cast nonce {trader} --rpc-url {RPC}").strip()
print("nonce of 2a11d0b0:", nc)
# Get its first trade in window to see position size word3 (0x60da4800 = ?)
val = 0x60da4800
print("position size word 0x60da4800 =", val, "USDC6 =>", val/1e6)

# Get list of recent txns FROM this address via logs of its own address
# Check its proxy/owner - get creation via a recent tx it sent
out = run(f"cast logs --json --rpc-url {RPC} --from-block {int(run(f'cast block-number -r {RPC}').strip())-500} --address {trader}")
print("recent logs from trader wallet:", (json.loads(out) if out.startswith('[') else out)[:0])
