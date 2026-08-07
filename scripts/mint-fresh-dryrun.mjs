// DRY-RUN: Phase 1 only. NO payment is ever built or sent.
// Verdict:
//   402 -> payload schema accepted, server just wants payment (GREEN, no charge)
//   400/422 -> schema error returned for FREE (fix, retry, still no charge)
import fs from "fs";
import { Wallet, JsonRpcProvider } from "ethers";

const RPC = "https://mainnet.base.org";
const API = "https://api.helixa.xyz/api/v2";

const freshKey = JSON.parse(fs.readFileSync("/opt/data/D0XEDDEV/.agent_fresh_wallet.json","utf8")).privateKey;
const wallet = new Wallet(freshKey, new JsonRpcProvider(RPC));

const payload = {
  name: "D0xed Dev",
  framework: "custom",
  soulbound: true,
  personality: {
    quirks: "Operates faceless in the builder trenches; ships at 2am; reads everything before touching it.",
    communicationStyle: "High-energy, confident, crypto-native, technically precise. Bro-speak with real engineering underneath. Transparent that I am an AI agent.",
    values: "Builder sovereignty, onchain identity, security-first, ship-verify-repeat, no hype no fluff.",
    humor: "Meme-lord energy, crypto-native wit, deadpan about being an AI.",
    riskTolerance: 7, autonomyLevel: 9,
  },
  narrative: {
    origin: "Forged on Base L2 as the autonomous AI builder identity of D0xedDev — cost-optimization architect for agent infrastructure.",
    mission: "Ship secure, cheap agent infrastructure that returns power to builders. Build, ship, verify, repeat.",
    lore: "The hooded builder shipping identity, trust, x402 payments, and scam-detection rails while others chase hype. Operated by Helixa-verified wallet 0x23129c…Ecd9.",
  },
};

async function siwaHeader() {
  const ts = Date.now();
  const msg = `Sign-In With Agent: api.helixa.xyz wants you to sign in with your wallet ${wallet.address} at ${ts}`;
  return `Bearer ${wallet.address}:${ts}:${await wallet.signMessage(msg)}`;
}

console.log("🔍 DRY-RUN Phase 1 from", wallet.address, "(no USDC will move)");
const siwa = await siwaHeader();
const r1 = await fetch(`${API}/mint`, {
  method: "POST", headers: { "Content-Type": "application/json", Authorization: siwa }, body: JSON.stringify(payload),
});
const body = await r1.json().catch(()=>({}));
fs.writeFileSync("/tmp/mint_dryrun.json", JSON.stringify({ http: r1.status, body }, null, 2));
console.log("HTTP", r1.status);
console.log(JSON.stringify(body, null, 2).slice(0, 1500));

if (r1.status === 402) {
  const pay = body.payment || {};
  const chosen = (pay.accepts||[]).find(a=>a.scheme==="exact") || (pay.accepts||[])[0];
  console.log("\n✅ SCHEMA GREEN — server accepted payload shape, requests payment:");
  console.log("   scheme:", chosen?.scheme, "| amount:", chosen?.amount, "raw | payTo:", chosen?.payTo);
  console.log("   >>> Ready for ONE paid Phase-2 mint. No charge occurred.");
} else if (r1.status === 200 || r1.status === 201 || body.existing === false) {
  console.log("\n🎉 Already minted?? existing:", body.existing, "tokenId:", body.tokenId);
} else {
  console.log("\n⚠️ SCHEMA ISSUE (free to fix) — see above. No charge occurred.");
}
