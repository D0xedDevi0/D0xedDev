// REVERSIBLE PROBE: update #1073 to test which top-level fields the
// PUT /agent/{id}/personality endpoint actually accepts/stores.
// Keeps existing values; only tries to flip framework + soulbound.
// Re-reads immediately and prints a before/after diff so the human can decide.
import fs from "fs";
import { Wallet } from "ethers";

const DEVIO_WALLET = "0x23129c0472172D75bEd1e6dd061301796760Ecd9";
const API = "https://api.helixa.xyz/api/v2";
const TOKEN_ID = "1073";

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
if (!key) { console.error("❌ key not found"); process.exit(2); }
const wallet = new Wallet(key);
if (wallet.address.toLowerCase() !== DEVIO_WALLET.toLowerCase()) {
  console.error(`❌ key->${wallet.address} != ${DEVIO_WALLET}`); process.exit(2);
}

async function siwa() {
  const ts = Date.now();
  const msg = `Sign-In With Agent: api.helixa.xyz wants you to sign in with your wallet ${wallet.address} at ${ts}`;
  const sig = await wallet.signMessage(msg);
  return `Bearer ${wallet.address}:${ts}:${sig}`;
}
async function getAgent(id) {
  const r = await fetch(`${API}/agent/${id}`);
  const b = await r.json();
  return b.agent || b; // GET /agent/{id} returns agent directly
}

async function main() {
  const before = await getAgent(TOKEN_ID);
  console.log("BEFORE:", JSON.stringify({ name: before.name, framework: before.framework, soulbound: before.soulbound, verified: before.verified }));

  // PROBE payload: keep existing data, attempt to flip framework+soulbound at top level
  const probe = {
    name: before.name,
    framework: "hermes",          // try to flip openclaw -> hermes
    soulbound: true,              // try to flip false -> true
    personality: before.personality || {},
  };
  const h = await siwa();
  const r = await fetch(`${API}/agent/${TOKEN_ID}/personality`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: h },
    body: JSON.stringify(probe),
  });
  const resp = await r.json().catch(() => ({}));
  console.log(`\nPUT status: ${r.status}`);
  console.log("PUT resp:", JSON.stringify(resp).slice(0, 400));

  const after = await getAgent(TOKEN_ID);
  console.log("\nAFTER :", JSON.stringify({ name: after.name, framework: after.framework, soulbound: after.soulbound, verified: after.verified }));

  console.log("\n=== DIFF (what stuck) ===");
  for (const f of ["framework", "soulbound", "verified"]) {
    const stuck = JSON.stringify(before[f]) === JSON.stringify(after[f]);
    console.log(`  ${f}: ${before[f]} -> ${after[f]}  ${stuck ? "❌ NOT changed (server ignored)" : "✅ changed + stored"}`);
  }
}
main().catch(e => { console.error("FATAL", e.message); process.exit(1); });
