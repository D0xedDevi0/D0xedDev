// ERC-8004 canonical registration for a Helixa V2 agent.
// Usage: KEY_FILE=/path/to/controller.json node scripts/erc8004-register.mjs <agentId>
import { Wallet, JsonRpcProvider, Contract, formatEther } from "ethers";
import fs from "fs";

const KEY_FILE = process.env.KEY_FILE;
if (!KEY_FILE) { console.error("KEY_FILE env required"); process.exit(1); }
const agentId = process.argv[2];
if (!agentId) { console.error("agentId required"); process.exit(1); }

const key = JSON.parse(fs.readFileSync(KEY_FILE, "utf8")).privateKey;
const REG = "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432";
const ABI = ["function register(string) returns (uint256)", "event Registered(uint256 indexed agentId, string dataURI, address indexed owner)"];
const RPC = "https://mainnet.base.org";

const w = new Wallet(key);
const addr = await w.getAddress();

async function siwa() {
  const ts = Date.now();
  const sig = await w.signMessage(`Sign-In With Agent: api.helixa.xyz wants you to sign in with your wallet ${addr} at ${ts}`);
  return `Bearer ${addr}:${ts}:${sig}`;
}

const r = await fetch(`https://api.helixa.xyz/api/v2/agent/${agentId}/crossreg`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: await siwa() },
  body: "{}"
});
const d = await r.json();
if (!d.canonicalRegistration) { console.error("crossreg failed:", JSON.stringify(d)); process.exit(1); }

const uri = d.canonicalRegistration.dataURI;
console.log("dataURI len:", uri.length, "| ownerMustBeCaller:", d.canonicalRegistration.ownerMustBeCaller);
console.log("decoded name:", JSON.parse(Buffer.from(uri.split("base64,")[1], "base64").toString()).name);

const prov = new JsonRpcProvider(RPC);
const bal = await prov.getBalance(addr);
console.log("controller ETH:", formatEther(bal));
if (bal === 0n) { console.error("NO ETH for gas — abort"); process.exit(1); }

const cw = new Wallet(key, prov);
const contract = new Contract(REG, ABI, cw);
const gas = await contract.register.estimateGas(uri);
console.log("gas estimate:", gas.toString());

const tx = await contract.register(uri);
console.log("TX:", tx.hash);
const rc = await tx.wait();
console.log("mined block", rc.blockNumber, "status", rc.status);
for (const l of rc.logs) {
  try { const p = contract.interface.parseLog(l); if (p) console.log("EVENT", p.name, p.args.map(String)); } catch {}
}
