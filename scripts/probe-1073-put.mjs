// Probe undocumented full-update endpoint for #1073.
// BACKUP current state first (saved to /tmp/1073_before_put.json) so we can roll back.
// Use SIWA auth (same as mint script). Test PUT /api/v2/agent/{id} with canonical
// text + framework=hermes, but KEEP soulbound as-is (false) — leave soulbound decision separate.
import fs from "fs";
import { Wallet } from "ethers";

const API = "https://api.helixa.xyz/api/v2";
const ID = 1073;
const DEVIO_WALLET = "0x23129c0472172D75bEd1e6dd061301796760Ecd9";

function loadKey() {
  for (const f of ["/opt/data/.env.d0xeddev_populated", "/opt/data/.env"]) {
    if (!fs.existsSync(f)) continue;
    for (const ln of fs.readFileSync(f, "utf8").split("\n")) {
      const m = ln.match(/^\s*(?:export\s+)?(TRADING_WALLET_PRIVATE_KEY|WALLET_PRIVATE_KEY|AGENT_SIGNING_KEY)\s*=\s*["']?([0-9a-fA-Fx]{64})["']?\s*$/);
      if (m) return m[2];
    }
  }
  return null;
}
const wallet = new Wallet(loadKey());
if (wallet.address.toLowerCase() !== DEVIO_WALLET.toLowerCase()) {
  console.error("❌ key mismatch"); process.exit(2);
}
async function siwa() {
  const ts = Date.now();
  const msg = `Sign-In With Agent: api.helixa.xyz wants you to sign in with your wallet ${wallet.address} at ${ts}`;
  const sig = await wallet.signMessage(msg);
  return `Bearer ${wallet.address}:${ts}:${sig}`;
}

// 1) BACKUP
const before = await (await fetch(`${API}/agent/${ID}`)).json();
fs.writeFileSync("/tmp/1073_before_put.json", JSON.stringify(before, null, 2));
console.log("BACKUP saved. Current name/framework/soulbound:",
  before.name, before.framework, before.soulbound);

// 2) Probe endpoints (existence only via status; send canonical-but-reversible body)
const body = {
  name: "D0xed Dev",
  framework: "hermes",
  soulbound: false, // KEEP current value; do not toggle yet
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

for (const ep of [`/agent/${ID}`, `/agent/${ID}/update`, `/agent/${ID}/config`]) {
  const auth = await siwa();
  try {
    const r = await fetch(`${API}${ep}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: auth },
      body: JSON.stringify(body),
    });
    const t = await r.text();
    console.log(`\n[PUT ${ep}] HTTP ${r.status}`);
    console.log(t.slice(0, 400));
  } catch (e) {
    console.log(`\n[PUT ${ep}] FETCH ERR ${e.message.slice(0, 100)}`);
  }
}
console.log("\n=== after-probe re-read ===");
const after = await (await fetch(`${API}/agent/${ID}`)).json();
console.log("name/framework/soulbound:", after.name, after.framework, after.soulbound);
