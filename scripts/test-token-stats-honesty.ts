import assert from "node:assert/strict";
import { normalizeTokenStatsResponse as normalize } from "../app/lib/public-status";

const result = normalize({ status: "ready", price: 0.123, holders: "live" });
assert.equal(result.price, 0.123, "partial holder data must not replace a valid price");
assert.equal(result.holders, null, "unknown holder count is not invented");
console.log("partial token metrics: passed");

assert.deepEqual(normalize({ topHolders: [] }).topHolders, [], "empty holders must remain empty");
assert.deepEqual(
  normalize({ topHolders: [{ address: "0x123", balance: "1", percentage: 1 }] }).topHolders,
  [],
  "invalid identifiers must not be shown",
);
console.log("honest holder lists: passed");

for (const value of [null, undefined, NaN, Infinity, -1]) {
  const body = normalize({ status: "ready", price: value });
  assert.equal(body.price, null);
}
assert.equal(normalize({ price: 0, holders: 0 }).price, 0);
assert.equal(normalize({ price: 0, holders: 0 }).holders, 0);
assert.equal(normalize({ holders: 1.5 }).holders, null);
assert.equal(
  normalize({
    status: "ready",
    price: -1,
    marketCap: 0,
    fdv: 0,
    volume24h: 0,
    circulating: "0",
    totalSupply: "0",
    holders: 0,
    topHolders: [],
  }).status,
  "degraded",
);
console.log("numeric unknown/zero/status boundaries passed");

// Live market data with unknown holder/supply data is a healthy market feed, not a
// degraded site: status stays 'ready' and the gap is disclosed in the message.
const marketLive = normalize({
  status: "ready",
  price: 0.123,
  marketCap: 160000,
  fdv: 400000,
  volume24h: 12500,
  circulating: null,
  totalSupply: null,
  holders: null,
  topHolders: [],
  message: "Holder counts and on-chain supply are not provided by this source.",
});
assert.equal(marketLive.status, "ready", "live market data must not be reported as a degraded site");
assert.equal(marketLive.holders, null, "unknown holders stay unknown even when ready");
assert.ok(
  marketLive.message && marketLive.message.includes("Holder counts"),
  "the holder/supply gap is disclosed",
);

// An empty market feed is genuinely degraded, not ready.
const marketEmpty = normalize({
  status: "ready",
  price: null,
  marketCap: null,
  fdv: null,
  volume24h: null,
  circulating: null,
  totalSupply: null,
  holders: null,
  topHolders: [],
});
assert.equal(marketEmpty.status, "degraded", "no market data is not ready");

// A fabricated/absent price can never be reported as ready.
const noPrice = normalize({ status: "ready", price: null, marketCap: 1, fdv: 1, volume24h: 1, topHolders: [] });
assert.equal(noPrice.status, "degraded", "price is required for a live market feed");
console.log("market-live vs degraded status boundaries passed");
