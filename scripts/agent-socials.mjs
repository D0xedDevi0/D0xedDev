// Write socials (via human-update) and/or traits (via update) for a Helixa agent.
// Usage: KEY_FILE=/path/to/controller.json node scripts/agent-socials.mjs <agentId> <payload.json>
// payload.json shape: { "social": { "twitter":"@handle", "website":"https://...", "github":"user" }, "traits": [{ "name":"defi-native", "category":"skill" }] }
import { Wallet } from "ethers";
import fs from "fs";

const KEY_FILE = process.env.KEY_FILE;
const agentId = process.argv[2];
const payload = JSON.parse(fs.readFileSync(process.argv[3], "utf8"));
const key = JSON.parse(fs.readFileSync(KEY_FILE, "utf8")).privateKey;

const w = new Wallet(key);
const addr = await w.getAddress();
const sa = async () => {
  const ts = Date.now();
  const sig = await w.signMessage(`Sign-In With Agent: api.helixa.xyz wants you to sign in with your wallet ${addr} at ${ts}`);
  return `Bearer ${addr}:${ts}:${sig}`;
};
const post = async (path, body, auth) => {
  const r = await fetch(`https://api.helixa.xyz/api/v2/agent/${agentId}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(auth ? { Authorization: auth } : {}) },
    body: JSON.stringify(body)
  });
  return [r.status, await r.text()];
};

if (payload.traits) {
  const [s, t] = await post("/update", { traits: payload.traits }, await sa());
  console.log("UPDATE(traits):", s, t.slice(0, 200));
}
if (payload.social) {
  const ts = Date.now();
  const msg = `Helixa: Update agent #${agentId} at ${ts}`;
  const sig = await w.signMessage(msg);
  const [s, t] = await post("/human-update", { signature: sig, message: msg, social: payload.social });
  console.log("HUMAN-UPDATE(social):", s, t.slice(0, 200));
}
