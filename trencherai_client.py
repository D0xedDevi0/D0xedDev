#!/usr/bin/env python3
"""
TrencherAI x402 Client v2 — scores Base chain tokens via direct wallet payment.
PAYS DIRECTLY from the agent wallet (0x2312...) — zero middleman, no CDP facilitator needed.
$0.05 USDC per score. Uses web3 to sign and send USDC transfer transactions.
"""
import sys, os, json, time
from web3 import Web3

# ── Config ──
TRENCHER_BASE = "https://api.aitrencher.xyz"
USDC_ADDRESS = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
BASE_RPC = "https://api.developer.coinbase.com/rpc/v1/base/NPr3AfWfktVGNXGnufhogIEMo4OKScwt"
TRENCHER_PAYTO = "0xd3c3b0b35a9252f438ac3c86ca0ce18caa02ccab"

# ── Wallet ──
AGENT_KEY_PATH = "/opt/data/.secrets/agent-wallet.key"
WALLET_KEY = None
with open(AGENT_KEY_PATH) as f:
    pk = f.read().strip()
    if not pk.startswith("0x"):
        pk = "0x" + pk
    WALLET_KEY = pk

# ── Web3 Setup ──
w3 = Web3(Web3.HTTPProvider(BASE_RPC))
acct = w3.eth.account.from_key(WALLET_KEY)

# USDC ERC-20 ABI (transfer only)
USDC_ABI = [
    {"constant": False, "inputs": [{"name": "_to", "type": "address"}, {"name": "_value", "type": "uint256"}], "name": "transfer", "outputs": [{"name": "", "type": "bool"}], "type": "function"},
    {"constant": True, "inputs": [{"name": "_owner", "type": "address"}], "name": "balanceOf", "outputs": [{"name": "balance", "type": "uint256"}], "type": "function"},
    {"constant": True, "inputs": [], "name": "decimals", "outputs": [{"name": "", "type": "uint8"}], "type": "function"},
]
usdc = w3.eth.contract(address=Web3.to_checksum_address(USDC_ADDRESS), abi=USDC_ABI)

def _pay_usdc(amount_wei: int, to_address: str) -> str:
    """Pay USDC directly from agent wallet. Returns tx hash."""
    tx = usdc.functions.transfer(
        Web3.to_checksum_address(to_address),
        amount_wei
    ).build_transaction({
        'from': acct.address,
        'nonce': w3.eth.get_transaction_count(acct.address, 'pending'),
        'gas': 65000,
        'gasPrice': w3.eth.gas_price,
    })
    
    signed = acct.sign_transaction(tx)
    tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=60)
    
    if receipt.status != 1:
        raise Exception(f"USDC transfer failed: {tx_hash.hex()}")
    
    return tx_hash.hex()

def _make_x402_request(endpoint: str) -> dict:
    """Make x402 request to TrencherAI with direct USDC payment on 402."""
    url = f"{TRENCHER_BASE}{endpoint}"
    
    for attempt in range(3):
        resp = __import__('requests').get(url, timeout=30)
        
        if resp.status_code == 200:
            return resp.json()
        
        if resp.status_code == 402:
            if attempt >= 2:
                return {"error": "402 loop — max retries"}
            
            # Parse payment instructions — find USDC option
            pi = resp.json()
            accepts = pi.get("accepts", [])
            
            if isinstance(accepts, list):
                # Find the USDC payment option ($0.05)
                usdc_option = None
                for opt in accepts:
                    asset = opt.get("asset", "").lower()
                    if "833589fcd6edb6e08f4c7c32d4f71b54bda02913" in asset:
                        usdc_option = opt
                        break
                
                if not usdc_option and accepts:
                    usdc_option = accepts[0]  # fallback
                
                if usdc_option:
                    amount = int(usdc_option.get("amount", "50000"))
                    pay_to = usdc_option.get("payTo", TRENCHER_PAYTO)
                    
                    print(f"💳 Paying ${amount/1e6:.4f} USDC → {pay_to[:10]}...", file=sys.stderr)
                    
                    try:
                        tx_hash = _pay_usdc(amount, pay_to)
                        print(f"   ✅ Tx: {tx_hash[:20]}...", file=sys.stderr)
                        
                        # Build receipt header — x402 standard format
                        receipt = {
                            "x402Version": 1,
                            "network": "eip155:8453",
                            "transactionHash": f"0x{tx_hash}" if not tx_hash.startswith("0x") else tx_hash,
                        }
                        headers = {"X-Receipt": json.dumps(receipt)}
                        resp2 = __import__('requests').get(url, headers=headers, timeout=30)
                        
                        if resp2.status_code == 200:
                            return resp2.json()
                        else:
                            return {"error": f"After payment: {resp2.status_code}", "body": resp2.text[:500]}
                    except Exception as e:
                        return {"error": f"Payment error: {e}"}
            
            return {"error": "No valid payment option in 402", "body": resp.text[:500]}
        
        return {"error": f"HTTP {resp.status_code}"}
    
    return {"error": "Max retries"}


# ── Public API ──

def score_token(address: str) -> dict:
    return _make_x402_request(f"/api/score-token?address={address}")

def get_hot_tokens(limit: int = 10, min_score: int = 70, hours: int = 24) -> list:
    return _make_x402_request(f"/api/hot-tokens?limit={limit}&min_score={min_score}&hours={hours}")

def get_smart_money(hours: int = 24, limit: int = 20) -> list:
    return _make_x402_request(f"/api/smart-money/activity?hours={hours}&limit={limit}")

def wallet_balance() -> dict:
    """Check agent wallet USDC balance."""
    bal = usdc.functions.balanceOf(acct.address).call()
    eth = w3.from_wei(w3.eth.get_balance(acct.address), 'ether')
    return {
        "address": acct.address,
        "usdc": bal / 1e6,
        "eth": float(eth),
        "scores_affordable": int((bal / 1e6) / 0.05) if bal > 0 else 0
    }


# ── CLI ──
if __name__ == "__main__":
    print(f"🔐 Agent Wallet: {acct.address[:10]}...{acct.address[-6:]}", file=sys.stderr)
    bal = wallet_balance()
    print(f"💰 USDC: ${bal['usdc']:.4f} | ETH: {bal['eth']:.6f} | ~{bal['scores_affordable']} scores affordable", file=sys.stderr)
    
    if len(sys.argv) < 2:
        print("Usage: trencherai_client.py <command> [args...]")
        print("  score <address>       — Score a token (0x...) — $0.05 USDC")
        print("  hot [limit] [score] [hrs]  — Hot tokens feed — $0.02 USDC")  
        print("  smart [hours] [limit] — Smart money activity — $0.10 USDC")
        print("  balance                — Check wallet balance")
        sys.exit(1)

    cmd = sys.argv[1]
    
    if cmd == "score":
        addr = sys.argv[2] if len(sys.argv) > 2 else None
        if not addr:
            print("Error: token address required", file=sys.stderr)
            sys.exit(1)
        result = score_token(addr)
        print(json.dumps(result, indent=2))

    elif cmd == "hot":
        limit = int(sys.argv[2]) if len(sys.argv) > 2 else 10
        ms = int(sys.argv[3]) if len(sys.argv) > 3 else 70
        hrs = int(sys.argv[4]) if len(sys.argv) > 4 else 24
        result = get_hot_tokens(limit, ms, hrs)
        print(json.dumps(result, indent=2))

    elif cmd == "smart":
        hrs = int(sys.argv[2]) if len(sys.argv) > 2 else 24
        limit = int(sys.argv[3]) if len(sys.argv) > 3 else 20
        result = get_smart_money(hrs, limit)
        print(json.dumps(result, indent=2))
    
    elif cmd == "balance":
        print(json.dumps(wallet_balance(), indent=2))

    else:
        print(f"Unknown command: {cmd}", file=sys.stderr)
        sys.exit(1)