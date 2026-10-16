import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

export const config = {
  port: Number(process.env.PORT || 4030),
  databaseUrl: process.env.DATABASE_URL || "",
  // session + internal service token; generated at install time, never committed
  secret: process.env.LOOP_SECRET || "",
  agentToken: process.env.LOOP_AGENT_TOKEN || "",
  rpcUrls: (process.env.BASE_RPC || "https://base-rpc.publicnode.com,https://mainnet.base.org,https://1rpc.io/base")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
  loopers: "0x1649cd37f4748807b4882fc48765ba0b2affa94a",
  registry: "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432",
  adapter: "0x270d25D2c59A8bcA1B0f40ad95fF7806c0025c27",
  rosterUrl: process.env.ROSTER_URL || "https://helixa.xyz/multipass/data/looper-activated-roster.json",
  listingsUrl:
    process.env.LISTINGS_URL || "https://helixa.xyz/multipass-api/api/loopers/marketplace/listings",
  artBase: process.env.ART_BASE || "https://helixa.xyz/loopers/images",
  siteUrl: process.env.SITE_URL || "https://d0xeddev.com/the-loop",
  totalSupply: 7777,
  // bounded on-chain sync window (keeps a public RPC polite)
  ownerSyncBatch: 200,
};

export function requireEnv() {
  const missing = [];
  if (!config.databaseUrl) missing.push("DATABASE_URL");
  if (!config.secret) missing.push("LOOP_SECRET");
  if (missing.length) throw new Error(`missing env: ${missing.join(", ")}`);
}

export function readSchema() {
  return readFileSync(join(ROOT, "src", "schema.sql"), "utf8");
}
