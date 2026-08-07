// SIWA-signed verification of agent #5287 from the FRESH wallet (its controller).
// Captures cred/points BEFORE and AFTER to measure the aura delta.
import fs from "fs";
import { Wallet } from "ethers";

const BASE = "https://api.helixa.xyz/api/v2";
const ID = "5287";
const freshKey = JSON.parse(fs.readFileSync("/opt/data/D0XEDDEV/.agent_fresh_wallet.json","utf8")).privateKey;
const wallet = new Wallet(freshKey);
console.log("Signed by FRESH controller:", wallet.address);

async function siwa() {
  const ts = Date.now();
  const msg = `Sign-In With Agent: api.helixa.xyz wants you to sign in with your wallet ${wallet.address} at ${ts}`;
  return `Bearer ${wallet.address}:${ts}:${await wallet.signMessage(msg)}`;
}
async function get(j) {
  const r = await fetch(`${BASE}${j}`);
  const b = await r.json().catch(()=>({}));
  return { status: r.status, body: b };
}
function cred(p) {
  const a = p.body.agent || p.body;
  return { verified: a.verified, cred: a.credScore, points: a.points, traits: a.traitCount };
}

const before = await get(`/agent/${ID}`);
console.log("\nBEFORE:", JSON.stringify(cred(before)));

const credBefore = await get(`/agent/${wallet.address}/cred`);
console.log("CRED BREAKDOWN before:", JSON.stringify(credBefore.body).slice(0,400));

const h = await siwa();
const v = await fetch(`${BASE}/agent/${ID}/verify`, { method: "POST", headers: { Authorization: h } });
const vb = await v.json().catch(()=>({}));
console.log("\nVERIFY HTTP", v.status, "→", JSON.stringify(vb).slice(0,500));

// poll a few times for indexer
let after, afterCred;
for (let i=0; i<5; i++) {
  await new Promise(r=>setTimeout(r, 2500));
  after = await get(`/agent/${ID}`);
  afterCred = await get(`/agent/${wallet.address}/cred`);
  const c = cred(after);
  if (c.verified !== before.body.agent?.verified) break;
}
console.log("\nAFTER :", JSON.stringify(cred(after)));
console.log("CRED BREAKDOWN after :", JSON.stringify(afterCred.body).slice(0,400));
const c0 = cred(before), c1 = cred(after);
console.log("\n=== DELTA ===");
console.log("verified:", c0.verified, "→", c1.verified);
console.log("credScore:", c0.cred, "→", c1.cred, `(Δ${ (c1.cred??0)-(c0.cred??0) })`);
console.log("points:  ", c0.points, "→", c1.points, `(Δ${ (c1.points??0)-(c0.points??0) })`);
console.log("traits:  ", c0.traits, "→", c1.traits);
