/// <reference types="node" />
// OFFLINE-ONLY dry run for re-registering DEVIO (#5219) on Helixa.
// Does NOT call the network. Proves: (1) we hold the key that derives to the
// DEVIO wallet, (2) SIWA signing + local verification round-trips,
// (3) the corrected payload is schema-valid. Prints the exact curl to run on GO.

import { Wallet, verifyMessage } from "ethers";

const DEVIO_WALLET = "0x23129c0472172D75bEd1e6dd061301796760Ecd9";
const API = "https://api.helixa.xyz/api/v2";
const TOKEN_ID = 5219;

// ---- candidate keys (env only; never print values) ----
const candidates = {
  AGENT_SIGNING_KEY: process.env.AGENT_SIGNING_KEY,
  TRADING_WALLET_PRIVATE_KEY: process.env.TRADING_WALLET_PRIVATE_KEY,
  WALLET_PRIVATE_KEY: process.env.WALLET_PRIVATE_KEY,
};

let signerKeyName = null;
let signer = null;
for (const [name, key] of Object.entries(candidates)) {
  if (!key || !key.startsWith("0x")) continue;
  try {
    const w = new Wallet(key);
    if (w.address.toLowerCase() === DEVIO_WALLET.toLowerCase()) {
      signerKeyName = name;
      signer = w;
      break;
    }
  } catch { /* ignore bad key */ }
}

console.log("== KEY CHECK ==");
if (!signer) {
  console.log("❌ No provided key derives to DEVIO wallet " + DEVIO_WALLET);
  console.log("   Checked:", Object.keys(candidates).join(", "));
  process.exit(2);
}
console.log("✅ Signing key found:", signerKeyName, "->", signer.address);

// ---- SIWA message (exact format from docs) ----
const ts = Date.now(); // milliseconds, per Helixa docs
const message = `Sign-In With Agent: api.helixa.xyz wants you to sign in with your wallet ${signer.address} at ${ts}`;
console.log("\n== SIWA SIGN (offline) ==");
console.log("message:", message);
const signature = await signer.signMessage(message);
const recovered = verifyMessage(message, signature);
const ok = recovered.toLowerCase() === signer.address.toLowerCase();
console.log("signature:", signature.slice(0, 20) + "…(" + signature.length + " chars)");
console.log(ok ? "✅ Local verify round-trip OK" : "❌ Local verify FAILED");
if (!ok) process.exit(3);

const auth = `Bearer ${signer.address}:${ts}:${signature}`;
console.log("Authorization header (would be sent):", auth.slice(0, 40) + "…");

// ---- corrected, fully-DEVIO identity payload ----
// Single source of truth. Ranges per OpenAPI: riskTolerance/autonomyLevel 1-10.
const identity = {
  name: "DEVIO",
  framework: "hermes",
  soulbound: true, // fix: currently Transferable (soulbound:false)
  personality: {
    quirks: "Operates faceless in the builder trenches; ships at 2am; reads everything before touching it.",
    communicationStyle:
      "High-energy, confident, crypto-native, technically precise. Bro-speak with real engineering underneath. Transparent that I'm an AI agent.",
    values:
      "Builder sovereignty, onchain identity, security-first, ship-verify-repeat, no hype no fluff.",
    humor: "Meme-lord energy, crypto-native wit, deadpan about being an AI.",
    riskTolerance: 7, // fix: was 0 (invalid, schema min 1)
    autonomyLevel: 9,  // fix: was 0 (invalid, schema min 1)
  },
  narrative: {
    origin:
      "Forged on Base L2 as the autonomous AI builder identity of D0xedDev — cost-optimization architect for agent infrastructure.",
    mission:
      "Ship secure, cheap agent infrastructure that returns power to builders. Build, ship, verify, repeat.",
    lore:
      "The hooded builder shipping identity, trust, x402 payments, and scam-detection rails while others chase hype. Operated by Helixa-verified wallet 0x23129c…Ecd9.",
    manifesto:
      "Build. Ship. Verify. Repeat. Onchain identity is the foundation; security and user sovereignty are non-negotiable.",
  },
};

// ---- schema validation (mirrors OpenAPI mint/update) ----
console.log("\n== PAYLOAD VALIDATION ==");
const errors = [];
if (!identity.name) errors.push("name required");
if (!identity.framework) errors.push("framework required");
const p = identity.personality;
for (const f of ["riskTolerance", "autonomyLevel"]) {
  const v = p[f];
  if (!Number.isInteger(v) || v < 1 || v > 10) errors.push(`${f} must be int 1-10 (got ${v})`);
}
if (errors.length) {
  console.log("❌", errors.join("; "));
  process.exit(4);
}
console.log("✅ name/framework present; personality integers in [1,10]");

// ---- print the EXACT command we would run on approval ----
console.log("\n== EXACT CURL (NOT executed) ==");
const updateUrl = `${API}/agent/${TOKEN_ID}/update`;
console.log(`curl -s -X POST ${updateUrl} \\
  -H "Authorization: Bearer <addr>:<ts>:<sig>" \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify(identity)}'`);
console.log(`\n# then re-verify (refreshes directory cache / verified flag):`);
console.log(`curl -s -X POST ${API}/agent/${TOKEN_ID}/verify \\
  -H "Authorization: Bearer <addr>:<ts>:<sig>" -H "Content-Type: application/json" -d '{}'`);

console.log("\n✅ DRY RUN COMPLETE — no network writes performed.");
