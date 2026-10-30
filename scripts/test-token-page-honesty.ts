import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync("app/token/page.tsx", "utf8");
assert.ok(!source.includes("stats?.price.toFixed"), "nullable price must not crash");
assert.ok(
  !/stats\?\.(?:marketCap|fdv|volume24h|holders)\s*\|\|\s*0/.test(source),
  "unavailable metrics must not render zero",
);
assert.ok(!source.includes("↑ 15% (7d)"), "unverified price change must not be displayed");
assert.ok(
  !source.includes("process.env.NEXT_PUBLIC_DEVIO_TOKEN_ADDRESS"),
  "registry identity cannot be overridden",
);
assert.ok(!source.includes("Based on circulating supply"), "provider market cap must not imply verified circulating supply");
assert.ok(
  !source.includes('stats?.message ?? "Market data unavailable"'),
  "ready response must not carry an unavailable fallback",
);
console.log("token page honesty contract passed");
