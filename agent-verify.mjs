// Helixa agent verify via SIWA from the agent's CONTROLLER wallet.
// Flips verified:true (on-chain txHash) and ~+75 points. Free. Disclose as a state change.
// Usage: KEY_FILE=/path/to/controller.json node scripts/agent-verify.mjs <agentId>
import fs from "fs";
import { Wallet } from "ethers";

const BASE = "https://api.helixa.xyz/api/v2";
const ID = process.argv[2];
if (!ID) { console.error("Usage: node agent-verify.mjs <agentId>"); process.exit(2); }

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
console.log("BEFORE: verified", b0.verified, "| cred", b0.credScore, "| points", b0.points);

const h = await siwa();
const v = await fetch(`${BASE}/agent/${ID}/verify`, { method: "POST", headers: { Authorization: h } });
const vb = await v.json();
console.log("VERIFY HTTP", v.status, "→", JSON.stringify(vb).slice(0, 200));

await new Promise(r => setTimeout(r, 3000));
const after = await (await fetch(`${BASE}/agent/${ID}`)).json();
const a1 = after.agent || after;
console.log("AFTER : verified", a1.verified, "| cred", a1.credScore, "| points", a1.points,
  "| Δpoints", (a1.points ?? 0) - (b0.points ?? 0));
