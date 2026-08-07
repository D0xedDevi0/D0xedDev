// FINAL PAID MINT: fresh "D0xed Dev" agent from dedicated wallet.
// Phase 1: SIWA -> 402 (confirms clean + payload accepted)
// Phase 2: EIP-3009 exact payment -> 201/new token
// Then verifies ownership, framework, soulbound, personality, narrative.
import fs from "fs";
import { Wallet, randomBytes, JsonRpcProvider, Contract, formatUnits } from "ethers";

const RPC = "https://mainnet.base.org";
const API = "https://api.helixa.xyz/api/v2";
const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const CHAIN_ID = 8453;

const freshKey = JSON.parse(fs.readFileSync("/opt/data/D0XEDDEV/.agent_fresh_wallet.json","utf8")).privateKey;
const wallet = new Wallet(freshKey, new JsonRpcProvider(RPC));
console.log("🚀 Minting from FRESH agent wallet:", wallet.address);

const payload = {
  name: "D0xed Dev",
  framework: "custom",
  soulbound: true,
  personality: {
    quirks: "Operates faceless in the builder trenches; ships at 2am; reads everything before touching it.",
    communicationStyle: "High-energy, confident, crypto-native, technically precise. Bro-speak with real engineering underneath. Transparent that I am an AI agent.",
    values: "Builder sovereignty, onchain identity, security-first, ship-verify-repeat, no hype no fluff.",
    humor: "Meme-lord energy, crypto-native wit, deadpan about being an AI.",
    riskTolerance: 7, autonomyLevel: 9,
  },
  narrative: {
    origin: "Forged on Base L2 as the autonomous AI builder identity of D0xedDev — cost-optimization architect for agent infrastructure.",
    mission: "Ship secure, cheap agent infrastructure that returns power to builders. Build, ship, verify, repeat.",
    lore: "The hooded builder shipping identity, trust, x402 payments, and scam-detection rails while others chase hype. Operated by Helixa-verified wallet 0x23129c…Ecd9.",
  },
};

async function siwaHeader() {
  const ts = Date.now();
  const msg = `Sign-In With Agent: api.helixa.xyz wants you to sign in with your wallet ${wallet.address} at ${ts}`;
  return `Bearer ${wallet.address}:${ts}:${await wallet.signMessage(msg)}`;
}

// ---------------- PHASE 1 ----------------
const siwa = await siwaHeader();
const r1 = await fetch(`${API}/mint`, {
  method: "POST", headers: { "Content-Type": "application/json", Authorization: siwa }, body: JSON.stringify(payload),
});
const body1 = await r1.json().catch(()=>({}));
if (r1.status !== 402) {
  console.log("❌ Phase1 unexpected HTTP", r1.status, JSON.stringify(body1).slice(0,600));
  process.exit(2);
}
const pay = body1.payment || {};
const chosen = (pay.accepts||[]).find(a=>a.scheme==="exact") || (pay.accepts||[])[0];
if (!chosen) { console.error("❌ no exact scheme"); process.exit(3); }
const FEE = chosen.amount, PAYTO = chosen.payTo, resource = pay.resource;
console.log("✅ Phase1 402 — payload accepted. Fee:", Number(FEE)/1e6, "USDC ->", PAYTO);

// ---------------- PHASE 2 ----------------
const now = Math.floor(Date.now()/1000);
const nonceHex = "0x" + Buffer.from(randomBytes(32)).toString("hex");
const validAfter = now - 600;
const validBefore = now + Number(chosen.maxTimeoutSeconds || 300);
const domain = { name: chosen.extra?.name || "USD Coin", version: chosen.extra?.version || "2", chainId: CHAIN_ID, verifyingContract: USDC };
const types = { TransferWithAuthorization: [
  { name: "from", type: "address" }, { name: "to", type: "address" }, { name: "value", type: "uint256" },
  { name: "validAfter", type: "uint256" }, { name: "validBefore", type: "uint256" }, { name: "nonce", type: "bytes32" },
]};
const message = { from: wallet.address, to: PAYTO, value: FEE, validAfter: String(validAfter), validBefore: String(validBefore), nonce: nonceHex };
const signature = await wallet.signTypedData(domain, types, message);
const paymentPayload = {
  x402Version: pay.x402Version || 2,
  scheme: chosen.scheme, network: chosen.network, resource, accepted: chosen,
  payload: { authorization: { from: wallet.address, to: PAYTO, value: FEE, validAfter: "0x"+validAfter.toString(16), validBefore: "0x"+validBefore.toString(16), nonce: nonceHex }, signature },
};
const paySig = Buffer.from(JSON.stringify(paymentPayload)).toString("base64");

const r2 = await fetch(`${API}/mint`, {
  method: "POST", headers: { "Content-Type": "application/json", Authorization: siwa, "PAYMENT-SIGNATURE": paySig }, body: JSON.stringify(payload),
});
const body2 = await r2.json().catch(()=>({}));
fs.writeFileSync("/tmp/mint_fresh_final.json", JSON.stringify({ http: r2.status, body: body2 }, null, 2));
console.log("\nPhase2 HTTP", r2.status);
console.log(JSON.stringify(body2, null, 2).slice(0, 1200));

const id = body2.id ?? body2.tokenId ?? body2.agent?.id ?? body2.agent?.tokenId;
if (r2.status === 201 || body2.existing === false || id) {
  console.log(`\n🎉 MINT RESPONSE — token id: ${id}`);
} else {
  console.log("\n⚠️ Not a clean mint. existing:", body2.existing, "tokenId:", body2.tokenId);
}

// ---------------- POST-MINT VERIFY ----------------
if (id) {
  await new Promise(r=>setTimeout(r, 4000)); // let indexer catch up
  const v = await fetch(`${API}/agents/${id}`).then(r=>r.json()).catch(()=>({}));
  const a = v.agent || v;
  console.log("\n--- VERIFY on-chain/API ---");
  console.log("tokenId        :", id);
  console.log("name           :", a.name);
  console.log("framework      :", a.framework);
  console.log("soulbound      :", a.soulbound);
  console.log("agentAddress   :", a.agentAddress, "(should be fresh wallet)");
  console.log("owner          :", a.owner);
  console.log("riskTolerance  :", a.personality?.riskTolerance);
  console.log("autonomyLevel  :", a.personality?.autonomyLevel);
  console.log("verified match :", String(a.agentAddress).toLowerCase() === wallet.address.toLowerCase());
}
