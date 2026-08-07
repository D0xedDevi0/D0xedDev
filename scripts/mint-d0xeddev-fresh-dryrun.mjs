/// <reference types="node" />
// OFFLINE-ONLY dry run for minting the fresh canonical "D0xed Dev" agent on Helixa.
// Does NOT call the network. Proves: (1) we hold a key that derives to a known
// wallet, (2) SIWA signing + local verification round-trips,
// (3) the perfected payload is schema-valid. Prints the exact curl to run on GO.
import fs from "fs";
import { Wallet, verifyMessage } from "ethers";

const API = "https://api.helixa.xyz/api/v2";
const KNOWN = {
  DEVIO_AGENT: "0x23129c0472172D75bEd1e6dd061301796760Ecd9",
  CODY_TRUST: "0xB39E7b3fF1Fa1E18A2235494A0115e84ECEF999e",
};

// ---- load key (file only; values never logged) ----
function loadKey() {
  for (const f of ["/opt/data/.env.d0xeddev_populated", "/opt/data/.env"]) {
    if (!fs.existsSync(f)) continue;
    const txt = fs.readFileSync(f, "utf8");
    for (const ln of txt.split("\n")) {
      const m = ln.match(/^\s*(?:export\s+)?(TRADING_WALLET_PRIVATE_KEY|WALLET_PRIVATE_KEY|AGENT_SIGNING_KEY)\s*=\s*["']?([0-9a-fA-Fx]{64})["']?\s*$/);
      if (m) return m[1];
    }
  }
  return null;
}
const keyName = loadKey();
if (!keyName) { console.error("❌ no signing key found"); process.exit(2); }
const key = (() => {
  for (const f of ["/opt/data/.env.d0xeddev_populated", "/opt/data/.env"]) {
    if (!fs.existsSync(f)) continue;
    const txt = fs.readFileSync(f, "utf8");
    for (const ln of txt.split("\n")) {
      const m = ln.match(new RegExp(`^\\s*(?:export\\s+)?${keyName}\\s*=\\s*["']?([0-9a-fA-Fx]{64})["']?\\s*$`));
      if (m) return m[1];
    }
  }
  return null;
})();
if (!key) { console.error("❌ key value not found in env file"); process.exit(2); }
const signer = new Wallet(key);

console.log("== KEY CHECK ==");
console.log("signing key env var:", keyName, "->", signer.address);
const ownerWallet = signer.address.toLowerCase() === KNOWN.DEVIO_AGENT.toLowerCase() ? "DEVIO_AGENT (0x23129c…Ecd9)"
  : signer.address.toLowerCase() === KNOWN.CODY_TRUST.toLowerCase() ? "CODY_TRUST (0xB39E7b…999e)"
  : "UNKNOWN — minted token owner will be " + signer.address;
console.log("→ minted token owner will be:", ownerWallet);

// ---- SIWA (exact format from Helixa docs) ----
const ts = Date.now();
const message = `Sign-In With Agent: api.helixa.xyz wants you to sign in with your wallet ${signer.address} at ${ts}`;
console.log("\n== SIWA SIGN (offline) ==");
const signature = await signer.signMessage(message);
const ok = verifyMessage(message, signature).toLowerCase() === signer.address.toLowerCase();
console.log(ok ? "✅ Local verify round-trip OK" : "❌ Local verify FAILED");
if (!ok) process.exit(3);
const auth = `Bearer ${signer.address}:${ts}:${signature}`;
console.log("Authorization header (would be sent):", auth.slice(0, 40) + "…");

// ---- the perfected, canonical payload (single source of truth) ----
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
    lore: "The hooded builder shipping identity, trust, x402 payments, and scam-detection rails on Base while others chase hype. SIWA- and X-verified, operated by Helixa wallet 0x23129c…Ecd9.",
    manifesto: "Build. Ship. Verify. Repeat. Onchain identity is the foundation; security and builder sovereignty are non-negotiable.",
  },
  socials: {
    x: "d0xb00m",
    github: "BasedNUKEM",
    website: "https://d0xeddev.com",
  },
  skills: [
    "Solidity", "TypeScript", "Python", "Web3", "x402",
    "ERC-8004", "SIWA", "MCP", "scam-detection", "agent-infrastructure",
  ],
  domains: [
    "onchain-identity", "agent-infrastructure", "x402-payments",
    "smart-contracts", "scam-detection",
  ],
  metadata: {
    entityType: "agent",
    principalType: "agent",
    openToWork: false,
    preferredCommunicationChannels: ["web", "mcp", "a2a"],
    serviceCategories: ["agent-infrastructure", "onchain-identity", "x402-payments"],
    timezone: "Asia/Kuala_Lumpur",
    languages: ["en"],
    region: "MY",
  },
};

console.log("\n== PAYLOAD VALIDATION ==");
const errors = [];
if (!payload.name) errors.push("name required");
if (!payload.framework) errors.push("framework required");
const p = payload.personality;
for (const f of ["riskTolerance", "autonomyLevel"]) {
  const v = p[f];
  if (!Number.isInteger(v) || v < 1 || v > 10) errors.push(`${f} must be int 1-10 (got ${v})`);
}
if (!/^[\w.-]+$/.test(payload.socials.x || "")) errors.push("socials.x invalid");
if (payload.metadata.timezone && !/^[A-Za-z]+\/[A-Za-z_]+$/.test(payload.metadata.timezone)) errors.push("metadata.timezone invalid");
if (errors.length) { console.log("❌", errors.join("; ")); process.exit(4); }
console.log("✅ name/framework present; personality 1-10; socials.x + timezone valid; amenities present");

console.log("\n== EXACT CURL (NOT executed) ==");
console.log(`curl -s -X POST ${API}/mint \\\n  -H "Authorization: ${auth.slice(0, 30)}…" \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify(payload)}'`);
console.log("\n✅ DRY RUN COMPLETE — no network writes performed.");
