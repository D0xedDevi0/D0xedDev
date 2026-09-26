/**
 * Faucet-fund: programmatically drip Base Sepolia ETH to the BASEDD00M deployer
 * Uses the CDP SDK + existing CDP JWT API creds (no captcha, fully autonomous).
 *
 * Usage: node faucet-fund.js [claimCount]
 *   claimCount defaults to 1 (single test claim). Each claim = 0.0001 ETH.
 */
import { CdpClient } from "@coinbase/cdp-sdk";
import { readFileSync } from "fs";

const TARGET = "0x929f0a45c38a220d6eC9599F704b0A9B9D23B67D";
const NETWORK = "base-sepolia";
const TOKEN = "eth";

const raw = readFileSync("/opt/data/.secrets/cdp-jwt.env", "utf-8");

// parse key name (single line)
const nameMatch = raw.match(/CDP_JWT_API_KEY_NAME=(.+)/);
if (!nameMatch) { console.error("missing CDP_JWT_API_KEY_NAME"); process.exit(1); }
const keyName = nameMatch[1].trim();

// the CDP SDK's jose importPKCS8 wants PKCS#8 ("PRIVATE KEY"), not SEC1 ("EC PRIVATE KEY")
const pem = readFileSync("/opt/data/.secrets/cdp-jwt-key-pkcs8.pem", "utf-8").trim();

process.env.CDP_API_KEY_ID = keyName;
process.env.CDP_API_KEY_SECRET = pem;

const claims = parseInt(process.argv[2] || "1", 10);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  console.log(`🎯 funding ${TARGET} — ${claims} claim(s) on ${NETWORK}`);
  const cdp = new CdpClient();

  for (let i = 0; i < claims; i++) {
    try {
      const res = await cdp.evm.requestFaucet({ address: TARGET, network: NETWORK, token: TOKEN });
      const hash = res?.transactionHash ?? res?.txHash ?? JSON.stringify(res);
      console.log(`  ✅ claim ${i + 1}/${claims}: tx ${hash}`);
    } catch (e) {
      console.error(`  ❌ claim ${i + 1} failed:`, e?.message || e);
      // stop on auth/config errors (not worth retrying)
      if (String(e).toLowerCase().includes("auth") || String(e).toLowerCase().includes("unauthorized") || String(e).toLowerCase().includes("401") || String(e).toLowerCase().includes("403")) {
        process.exit(1);
      }
    }
    if (i < claims - 1) await sleep(4000);
  }
  console.log("done");
}

main().catch((e) => { console.error("fatal:", e?.message || e); process.exit(1); });
