import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const revenueRoute = readFileSync(
  join(repoRoot, "devio-x402-server/routes/revenue.js"),
  "utf8",
);

assert.match(
  revenueRoute,
  /const rpcUrl\s*=\s*process\.env\.BASE_RPC_URL\s*\|\|\s*\(alchemyKey\s*\?\s*`https:\/\/base-mainnet\.g\.alchemy\.com\/v2\/\$\{alchemyKey\}`\s*:\s*null\)/s,
  "revenue route must prefer BASE_RPC_URL and only fall back to Alchemy when an API key is configured",
);

assert.match(
  revenueRoute,
  /if \(!rpcUrl\)/,
  "revenue route should gate on the resolved RPC URL rather than requiring only ALCHEMY_API_KEY",
);

assert.match(
  revenueRoute,
  /new JsonRpcProvider\(rpcUrl\)/,
  "revenue route should instantiate JsonRpcProvider with the resolved RPC URL",
);

assert.match(
  revenueRoute,
  /const network = await provider\.getNetwork\(\);\s*if \(network\.chainId !== 8453n\)/s,
  "revenue route should validate the provider network is Base Mainnet (chainId 8453)",
);

assert.doesNotMatch(
  revenueRoute,
  /new JsonRpcProvider\(\s*`https:\/\/base-mainnet\.g\.alchemy\.com\/v2\/\$\{alchemyKey\}`\s*\)/,
  "revenue route must not hard-require Alchemy when BASE_RPC_URL is already provisioned",
);

console.log("x402 revenue RPC config contract checks passed");
