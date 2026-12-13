/**
 * Accounting invariants for the revenue dashboard.
 *
 * The bug this locks down: the API used to add wallet balances + claimable fees
 * and label the sum "Total Revenue", so an unattended treasury read as earnings.
 * These assertions fail if that ever comes back.
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  computeRevenue,
  chainLabel,
  weiToEth,
  unitsToUsdc,
} from "../app/lib/revenue-accounting.ts";

const fees = {
  devioClaimable: "0",
  devioUsd: 0,
  wethClaimable: "0",
  wethUsd: 0,
  share: "95.00%",
};

test("a wallet balance is never reported as customer revenue", () => {
  const split = computeRevenue(
    { ethWei: "1000000000000000000", usdcUnits: "500000000", ethPriceUsd: 3000, ethPriceSource: "coingecko" },
    fees,
  );
  assert.equal(split.customerRevenueUsd, null, "customer revenue must stay null without a settlement");
  assert.equal(split.customerRevenueStatus, "unavailable");
  assert.equal(split.treasury.totalUsd, 3500);
  // the two are structurally distinct — the balance cannot leak into revenue
  assert.notEqual(split.treasury.totalUsd, split.customerRevenueUsd);
});

test("treasury and claimable fees are reported separately", () => {
  const split = computeRevenue(
    { ethWei: "0", usdcUnits: "381000", ethPriceUsd: 3000, ethPriceSource: "coingecko" },
    { ...fees, devioUsd: 0.05, wethUsd: 0.02 },
  );
  assert.equal(split.treasury.totalUsd, 0.381);
  assert.equal(split.claimableFeesUsd, 0.07);
  assert.ok(Math.abs((split.treasuryAndFeesUsd ?? 0) - 0.451) < 1e-12);
  assert.equal(split.customerRevenueUsd, null);
});

test("an unpriced ETH balance is null, not a fabricated number", () => {
  const split = computeRevenue(
    { ethWei: "1000000000000000", usdcUnits: "1000000", ethPriceUsd: null, ethPriceSource: "unavailable" },
    fees,
  );
  assert.equal(split.treasury.ethBalanceUsd, null);
  assert.equal(split.treasury.totalUsd, null);
  assert.equal(split.treasuryAndFeesUsd, null);
  assert.equal(split.priceSource, "unavailable");
  // the USDC leg is still readable even when ETH cannot be priced
  assert.equal(split.treasury.usdcBalance, "1.000000");
  assert.equal(split.treasury.usdcBalanceUsd, 1);
});

test("base-unit conversion is exact, with no float rounding", () => {
  assert.equal(weiToEth("1234567890123456"), "0.001234567890123456");
  assert.equal(unitsToUsdc("1"), "0.000001");
  assert.equal(unitsToUsdc("1000000"), "1.000000");
});

test("a testnet challenge can never be labelled mainnet", () => {
  assert.equal(chainLabel("eip155:8453"), "Base mainnet");
  assert.equal(chainLabel("eip155:84532"), "Base Sepolia (testnet)");
  assert.equal(chainLabel("eip155:1"), "eip155:1");
});
