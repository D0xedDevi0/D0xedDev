// Helixa agent profile integration via the undocumented-but-LIVE POST /agent/{id}/update route.
// Signs with SIWA from the agent's CONTROLLER wallet (the wallet that minted it).
// Fields accepted (verified 2026-07-18): personality, narrative, skills[], domains[], metadata.
// Fields REJECTED (updated:[]): traits, socials (use the website UI / founder vouch instead).
// Framework/soulbound are IMMUTABLE — not changed by this route.
// Usage: KEY_FILE=/path/to/controller.json node scripts/agent-update.mjs <agentId> <payload.json>
import fs from "fs";
import { Wallet } from "ethers";

const BASE = "https://api.helixa.xyz/api/v2";
const ID = process.argv[2];
const payloadFile = process.argv[3];
if (!ID || !payloadFile) { console.error("Usage: node agent-update.mjs <agentId> <payload.json>"); process.exit(2); }
const payload = JSON.parse(fs.readFileSync(payloadFile, "utf8"));

// Resolve controller key: prefer KEY_FILE (json {privateKey}) else env file TRADING_WALLET_PRIVATE_KEY
let key;
const kf = process.env.KEY_FILE;
if (kf && fs.existsSync(kf)) {
  key = JSON.parse(fs.readFileSync(kf, "utf8")).privateKey;
} else {
  const txt = fs.readFileSync("/opt/data/.env.d0xeddev_populated", "utf8");
  const m = txt.match(/TRADING_WALLET_PRIVATE_KEY\s*=\s*["']?([0-9a-fA-Fx]{64})["']?/);
  key = m && m[1];
}
if (!key) { console.error("❌ controller key not found"); process.exit(2); }
const w = new Wallet(key);
console.log("Signed by controller:", w.address);

async function siwa() {
  const ts = Date.now();
  const msg = `Sign-In With Agent: api.helixa.xyz wants you to sign in with your wallet ${w.address} at ${ts}`;
  return `Bearer ${w.address}:${ts}:${await w.signMessage(msg)}`;
}

const before = await (await fetch(`${BASE}/agent/${ID}`)).json();
const b0 = before.agent || before;
console.log("BEFORE: verified", b0.verified, "| cred", b0.credScore, "| points", b0.points, "| skills", JSON.stringify(b0.skills));

const h = await siwa();
const r = await fetch(`${BASE}/agent/${ID}/update`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: h },
  body: JSON.stringify(payload),
});
const b = await r.json();
console.log("UPDATE HTTP", r.status, "→ updated:", JSON.stringify(b.updated), "storage:", b.storage);

await new Promise(r => setTimeout(r, 3500));
const after = await (await fetch(`${BASE}/agent/${ID}`)).json();
const a1 = after.agent || after;
console.log("AFTER : verified", a1.verified, "| cred", a1.credScore, "| points", a1.points, "| skills", JSON.stringify(a1.skills));
console.log("profile: https://helixa.xyz/agent/" + ID);
