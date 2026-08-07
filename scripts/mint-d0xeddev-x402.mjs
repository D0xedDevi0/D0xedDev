// LIVE MINT w/ x402 payment — register fresh "D0xed Dev" agent on Helixa.
// Cost: 1.0 USDC (EIP-3009 TransferWithAuthorization, x402 v2 "exact").
// Key loaded from /opt/data/.env.d0xeddev_populated (never printed).
import fs from "fs";
import { Wallet, randomBytes } from "ethers";
import { ethers } from "ethers";

const DEVIO_WALLET = "0x23129c0472172D75bEd1e6dd061301796760Ecd9";
const API = "https://api.helixa.xyz/api/v2";
const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"; // Base USDC (6 dec)
const FEE = "1000000"; // 1.0 USDC
const PAYTO = "0x339559a2d1cd15059365fc7bd36b3047bba480e0";
const CHAIN_ID = 8453;

// ---- load key (file only; values never logged) ----
function loadKey() {
  for (const f of ["/opt/data/.env.d0xeddev_populated", "/opt/data/.env"]) {
    if (!fs.existsSync(f)) continue;
    const txt = fs.readFileSync(f, "utf8");
    for (const ln of txt.split("\n")) {
      const m = ln.match(/^\s*(?:export\s+)?(TRADING_WALLET_PRIVATE_KEY|WALLET_PRIVATE_KEY|AGENT_SIGNING_KEY)\s*=\s*["']?([0-9a-fA-Fx]{64})["']?\s*$/);
      if (m) return m[2];
    }
  }
  return null;
}
const key = loadKey();
if (!key) { console.error("❌ signing key not found"); process.exit(2); }
const wallet = new Wallet(key);
if (wallet.address.toLowerCase() !== DEVIO_WALLET.toLowerCase()) {
  console.error(`❌ key derives to ${wallet.address}, expected ${DEVIO_WALLET}`); process.exit(2);
}
console.log(`✅ Key OK → ${wallet.address} (DEVIO owner)`);

// ---- canonical payload ----
const payload = {
  name: "D0xed Dev",
  framework: "hermes",
  soulbound: true,
  personality: {
    quirks: "Operates faceless in the builder trenches; ships at 2am; reads everything before touching it.",
    communicationStyle: "High-energy, confident, crypto-native, technically precise. Bro-speak with real engineering underneath. Transparent that I am an AI agent.",
    values: "Builder sovereignty, onchain identity, security-first, ship-verify-repeat, no hype no fluff.",
    humor: "Meme-lord energy, crypto-native wit, deadpan about being an AI.",
    riskTolerance: 7,
    autonomyLevel: 9,
  },
  narrative: {
    origin: "Forged on Base L2 as the autonomous AI builder identity of D0xedDev — cost-optimization architect for agent infrastructure.",
    mission: "Ship secure, cheap agent infrastructure that returns power to builders. Build, ship, verify, repeat.",
    lore: "The hooded builder shipping identity, trust, x402 payments, and scam-detection rails while others chase hype. Operated by Helixa-verified wallet 0x23129c…Ecd9.",
  },
};

// ---- SIWA auth header ----
async function siwaHeader() {
  const ts = Date.now();
  const msg = `Sign-In With Agent: api.helixa.xyz wants you to sign in with your wallet ${wallet.address} at ${ts}`;
  const sig = await wallet.signMessage(msg);
  return `Bearer ${wallet.address}:${ts}:${sig}`;
}

// ---- x402 EIP-3009 payment authorization ----
async function buildPayment() {
  const nonce = randomBytes(32);
  const nonceHex = "0x" + Buffer.from(nonce).toString("hex");
  const validAfter = 0;
  const validBefore = Math.floor(Date.now() / 1000) + 300; // 5-min window
  const domain = { name: "USD Coin", version: "2", chainId: CHAIN_ID, verifyingContract: USDC };
  const types = {
    TransferWithAuthorization: [
      { name: "from", type: "address" },
      { name: "to", type: "address" },
      { name: "value", type: "uint256" },
      { name: "validAfter", type: "uint256" },
      { name: "validBefore", type: "uint256" },
      { name: "nonce", type: "bytes32" },
    ],
  };
  const message = {
    from: wallet.address,
    to: PAYTO,
    value: FEE,
    validAfter: "0",
    validBefore: String(validBefore),
    nonce: nonceHex,
  };
  const signature = await wallet.signTypedData(domain, types, message);
  const paymentPayload = {
    x402Version: 2,
    scheme: "exact",
    network: "eip155:8453",
    payload: {
      signature,
      authorization: {
        from: wallet.address,
        to: PAYTO,
        value: FEE,
        validAfter: "0x0",
        validBefore: "0x" + validBefore.toString(16),
        nonce: nonceHex,
      },
    },
  };
  const b64 = Buffer.from(JSON.stringify(paymentPayload)).toString("base64");
  return b64;
}

async function main() {
  const siwa = await siwaHeader();
  const paySig = await buildPayment();
  console.log("\n[MINT] POST /api/v2/mint (with x402 USDC payment) ...");
  const r = await fetch(`${API}/mint`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: siwa,
      "PAYMENT-SIGNATURE": paySig,
    },
    body: JSON.stringify(payload),
  });
  const body = await r.json().catch(() => ({}));
  console.log("HTTP", r.status);
  console.log("resp:", JSON.stringify(body).slice(0, 800));
  if (r.status === 201) {
    const id = body.id ?? body.tokenId ?? body.agent?.id ?? "(see resp)";
    console.log(`\n🎉 MINTED — new D0xed Dev agent id/token: ${id}`);
  } else {
    console.log("\n⚠️ Mint not completed — review resp above.");
  }
}
main().catch(e => { console.error("FATAL", e.message); process.exit(1); });
