import { readFile } from "node:fs/promises";
import { match, doesNotMatch } from "node:assert/strict";

async function main() {
  const page = await readFile("app/devio-trust/page.tsx", "utf8");
  const integrity = await readFile("app/lib/helixa-integrity.ts", "utf8");
  match(page, /DEVIO/);
  match(page, /#5219/);
  match(page, /LIVE TRUST SURFACE/);
  match(page, /collectHelixaIntegrity/);
  match(page, /OWNER VERIFIED/);
  match(page, /INDEX DRIFT DETECTED/);
  match(page, /Onchain Report API/);
  match(page, /Read-only/);
  match(page, /never requests a signature, wallet approval, payment, or private key/i);
  match(integrity, /api\.helixa\.xyz\/api\/v2/);
  doesNotMatch(page, /signMessage|writeContract|sendTransaction|paymentMiddleware|TRADING_WALLET_PRIVATE_KEY/);
  doesNotMatch(integrity, /Authorization|privateKey|TRADING_WALLET_PRIVATE_KEY/);
  console.log("DEVIO trust panel contract passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
