// Safe key-presence check: reads candidate key vars from env FILES, derives
// ONLY the public address (never prints key values). Exits 0 if DEVIO wallet
// is reachable, 2 if not.
import fs from "fs";
import { Wallet } from "ethers";

const TARGET = "0x23129c0472172D75bEd1e6dd061301796760Ecd9".toLowerCase();
const FILES = ["/opt/data/.env.d0xeddev_populated", "/opt/data/.env"];
const KEYVARS = ["TRADING_WALLET_PRIVATE_KEY", "WALLET_PRIVATE_KEY", "AGENT_SIGNING_KEY"];

let found = false;
for (const f of FILES) {
  if (!fs.existsSync(f)) { console.log("(missing) " + f); continue; }
  const txt = fs.readFileSync(f, "utf8");
  let key = null;
  for (const ln of txt.split("\n")) {
    const m = ln.match(/^\s*(?:export\s+)?(TRADING_WALLET_PRIVATE_KEY|WALLET_PRIVATE_KEY|AGENT_SIGNING_KEY)\s*=\s*["']?([0-9a-fA-Fx]{64})["']?\s*$/);
    if (m) { key = m[2]; break; }
  }
  if (!key) { console.log("(no key var in) " + f); continue; }
  try {
    const a = new Wallet(key).address.toLowerCase();
    const hit = a === TARGET;
    if (hit) found = true;
    console.log(`${f} -> ${a} ${hit ? "<== DEVIO WALLET" : ""}`);
  } catch (e) {
    console.log(f + " -> invalid key (" + e.message.slice(0, 30) + ")");
  }
}
console.log(found ? "\nRESULT: OK signing key reachable" : "\nRESULT: NO key derives to DEVIO");
process.exit(found ? 0 : 2);
