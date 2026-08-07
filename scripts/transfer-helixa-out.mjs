// Move all Helixa NFTs out of trading wallet -> user's main smart wallet.
// Reversible (destination is user-owned). Uses transferFrom (not safe*) because
// destination is a contract wallet that may not implement onERC721Received.
// Key loaded from /opt/data/.env.d0xeddev_populated — never printed.
import fs from "fs";
import { Wallet, Contract, JsonRpcProvider } from "ethers";

const RPC = "https://mainnet.base.org";
const HELIXA = "0x2e3B541C59D38b84E3Bc54e977200230A204Fe60";
const FROM = "0x23129c0472172D75bEd1e6dd061301796760Ecd9";
const TO = "0xb39e7b3ff1fa1e18a2235494a0115e84ecef999e";
const TOKENS = [1424, 5219, 1073, 1074];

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

const abi = [
  "function transferFrom(address from, address to, uint256 tokenId)",
  "function ownerOf(uint256 tokenId) view returns (address)",
];

const key = loadKey();
if (!key) { console.error("❌ signing key not found"); process.exit(2); }
const provider = new JsonRpcProvider(RPC);
const wallet = new Wallet(key, provider);
if (wallet.address.toLowerCase() !== FROM.toLowerCase()) {
  console.error(`❌ key derives to ${wallet.address}, expected ${FROM}`); process.exit(2);
}
console.log(`✅ Key OK → ${wallet.address} (trading wallet)`);
const c = new Contract(HELIXA, abi, wallet);

const results = [];
for (const id of TOKENS) {
  const owner = (await c.ownerOf(id)).toLowerCase();
  if (owner !== FROM.toLowerCase()) {
    console.log(`#${id}: owner is ${owner} (not us) — SKIP`);
    results.push({ id, status: "skipped-not-owner", owner });
    continue;
  }
  try {
    console.log(`#${id}: transferring...`);
    const tx = await c.transferFrom(FROM, TO, id);
    console.log(`#${id}: tx sent ${tx.hash}`);
    const rcpt = await tx.wait();
    console.log(`#${id}: mined in block ${rcpt.blockNumber}, status ${rcpt.status}`);
    const newOwner = (await c.ownerOf(id)).toLowerCase();
    const ok = newOwner === TO.toLowerCase();
    console.log(`#${id}: now owned by ${newOwner} ${ok ? "✅ LANDED" : "❌ mismatch"}`);
    results.push({ id, status: ok ? "transferred" : "mismatch", tx: tx.hash, newOwner });
  } catch (e) {
    console.error(`#${id}: ERROR ${e.message.slice(0, 160)}`);
    results.push({ id, status: "error", error: e.message.slice(0, 160) });
  }
}
console.log("\n=== SUMMARY ===");
for (const r of results) console.log(JSON.stringify(r));
const allOut = results.every(r => r.status === "transferred" || r.status === "skipped-not-owner");
console.log(allOut ? "\n✅ All wallet-held NFTs cleared" : "\n⚠️ Some transfers did not complete");
