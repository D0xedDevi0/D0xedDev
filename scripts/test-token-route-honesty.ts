import assert from "node:assert/strict";
import { GET } from "../app/api/token/stats/route";
import { NEW_DEVIO_ADDRESS } from "../app/lib/devio-registry";

const token = NEW_DEVIO_ADDRESS.toLowerCase();
const weth = "0x4200000000000000000000000000000000000006";
const basePair = (over = {}) => ({
  chainId: "base",
  pairAddress: "0x" + "9".repeat(40),
  baseToken: { address: NEW_DEVIO_ADDRESS },
  quoteToken: { address: weth },
  priceUsd: "0.123",
  priceNative: "0.00000004",
  marketCap: 160000,
  fdv: 400000,
  volume: { h24: 12500 },
  liquidity: { usd: 5000 },
  ...over,
});
const quotePair = (over = {}) => ({
  chainId: "base",
  pairAddress: "0x" + "8".repeat(40),
  baseToken: { address: weth },
  quoteToken: { address: NEW_DEVIO_ADDRESS },
  priceUsd: "2000",
  priceNative: "20000",
  marketCap: 999,
  fdv: 999,
  volume: { h24: 700 },
  liquidity: { usd: 4000 },
  ...over,
});

(async () => {
  const original = globalThis.fetch;
  const requested: string[] = [];
  const mock = (payload: unknown, ok = true) => async (url: any) => {
    requested.push(String(url));
    if (!ok) return new Response("boom", { status: 502 });
    return new Response(JSON.stringify(payload), { status: 200 });
  };
  try {
    // Base-side pair: provider metrics apply to DEVIO directly.
    globalThis.fetch = mock({ pairs: [basePair()] }) as any;
    let body = await (await GET()).json();
    assert.match(requested.at(-1) ?? "", /dex\/tokens\//, "must query by token, not by V4 pool id");
    assert.equal(body.price, 0.123, "live price must flow through");
    assert.equal(body.marketCap, 160000, "provider market cap passes through");
    assert.equal(body.fdv, 400000);
    assert.equal(body.volume24h, 12500);
    assert.equal(body.holders, null, "DexScreener has no holder count");
    assert.equal(body.circulating, null);
    assert.equal(body.totalSupply, null);
    assert.deepEqual(body.topHolders, [], "no fabricated holders");
    assert.equal(body.status, "ready", "a live market feed is not a degraded site");
    assert.ok(
      typeof body.message === "string" && body.message.includes("unavailable"),
      "the holder/supply gap is disclosed",
    );

    // Quote-side pair: never guess DEVIO's price from base-token price fields.
    globalThis.fetch = mock({ pairs: [quotePair()] }) as any;
    body = await (await GET()).json();
    assert.equal(body.price, null, "quote-side price is not safely determined from the base token's price fields");
    assert.equal(body.status, "degraded", "unknown quote-side price must be marked degraded");
    assert.equal(body.marketCap, null, "base-token market cap is not DEVIO market cap");
    assert.equal(body.fdv, null, "base-token FDV is not DEVIO FDV");
    assert.equal(body.volume24h, 700, "pair volume is shared");
    assert.equal(body.holders, null);

    // Best-liquidity selection across multiple DEVIO pairs.
    globalThis.fetch = mock({
      pairs: [
        basePair({ liquidity: { usd: 10 }, priceUsd: "1" }),
        basePair({ liquidity: { usd: 900000 }, priceUsd: "0.5" }),
      ],
    }) as any;
    body = await (await GET()).json();
    assert.equal(body.price, 0.5, "deepest pool wins");

    // Right pair shape but wrong chain must not be used.
    globalThis.fetch = mock({ pairs: [basePair({ chainId: "ethereum" })] }) as any;
    body = await (await GET()).json();
    assert.equal(body.price, null, "non-Base pair rejected");

    // Unrelated token pair must not be attributed to DEVIO.
    globalThis.fetch = mock({
      pairs: [basePair({ baseToken: { address: "0x" + "7".repeat(40) }, quoteToken: { address: weth } })],
    }) as any;
    body = await (await GET()).json();
    assert.equal(body.price, null, "unrelated token rejected");
    assert.equal(body.status, "degraded");

    // Not indexed yet: honest empty payload, no substitution.
    globalThis.fetch = mock({ pairs: [] }) as any;
    body = await (await GET()).json();
    assert.equal(body.price, null);
    assert.equal(body.holders, null);
    assert.deepEqual(body.topHolders, []);
    assert.equal(body.status, "degraded");
    assert.ok(
      typeof body.message === "string" && body.message.length > 0,
      "degraded responses explain themselves",
    );

    // HTTP failure path.
    globalThis.fetch = mock(null, false) as any;
    body = await (await GET()).json();
    assert.equal(body.price, null);
    assert.equal(body.status, "degraded");

    // Network exception path.
    globalThis.fetch = (async () => {
      throw new Error("test outage");
    }) as any;
    body = await (await GET()).json();
    assert.equal(body.price, null);
    assert.deepEqual(body.topHolders, []);
    assert.equal(body.status, "degraded");

    // Provider garbage must never become a number.
    globalThis.fetch = mock({
      pairs: [basePair({ priceUsd: "N/A", marketCap: "live", fdv: -5, volume: { h24: "unknown" } })],
    }) as any;
    body = await (await GET()).json();
    assert.equal(body.price, null, "unparseable price is not a number");
    assert.equal(body.marketCap, null);
    assert.equal(body.fdv, null, "negative valuation rejected");
    assert.equal(body.volume24h, null);

    assert.ok(
      requested.every((url) => url.toLowerCase().includes(token)),
      "token query is the only lookup",
    );
    console.log("token route: base/quote/liquidity/chain/empty/outage/garbage checks passed");
  } finally {
    globalThis.fetch = original;
  }
})();
