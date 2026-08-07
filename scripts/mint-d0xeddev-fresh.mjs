// LIVE MINT — register a fresh canonical "D0xed Dev" agent identity on Helixa.
// Key is loaded from /opt/data/.env.d0xeddev_populated (never printed).
// SIWA auth header built per the proven pattern used by helixa-devio-update.mjs.
import fs from "fs";
import { Wallet, verifyMessage } from "ethers";

const DEVIO_WALLET = "0x23129c0472172D75bEd1e6dd061301796760Ecd9";
const API = "https://api.helixa.xyz/api/v2";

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
    lore: "The hooded builder shipping identity, trust, x402 payments, and scam-detection rails on Base while others chase hype. SIWA- and X-verified, operated by Helixa wallet 0x23129c…Ecd9.",
    manifesto: "Build. Ship. Verify. Repeat. Onchain identity is the foundation; security and builder sovereignty are non-negotiable.",
  },
  // ---- amenities (socials, skills, domains, metadata) ----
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

// ---- SIWA auth ----
async function authHeader() {
  const ts = Date.now(); // ms, per Helixa docs
  const msg = `Sign-In With Agent: api.helixa.xyz wants you to sign in with your wallet ${wallet.address} at ${ts}`;
  const sig = await wallet.signMessage(msg);
  const ok = verifyMessage(msg, sig).toLowerCase() === wallet.address.toLowerCase();
  if (!ok) { console.error("❌ SIWA local verify FAILED"); process.exit(3); }
  return { header: `Bearer ${wallet.address}:${ts}:${sig}`, sig };
}

async function main() {
  const { header } = authHeader();
  console.log("\n[MINT] POST /api/v2/mint ...");
  const r = await fetch(`${API}/mint`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: header },
    body: JSON.stringify(payload),
  });
  const body = await r.json().catch(() => ({}));
  console.log("HTTP", r.status);
  console.log("resp:", JSON.stringify(body).slice(0, 600));
  if (r.status === 201) {
    const id = body.id ?? body.tokenId ?? body.agent?.id ?? "(see resp)";
    console.log(`\n🎉 MINTED — new D0xed Dev agent id/token: ${id}`);
  } else if (r.status === 402) {
    console.log("\n💸 402 Payment required — mint pricing is active; cannot proceed without payment config.");
  } else if (r.status === 401) {
    console.log("\n🔒 401 SIWA auth rejected — check message format / timestamp.");
  } else {
    console.log("\n⚠️ Unexpected status — review resp above.");
  }
}
main().catch(e => { console.error("FATAL", e.message); process.exit(1); });
