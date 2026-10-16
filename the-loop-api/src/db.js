import { createHash } from "node:crypto";
import pg from "pg";
import { config, readSchema } from "./config.js";

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  max: 6,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 8_000,
});

export async function q(text, params = []) {
  return pool.query(text, params);
}

export async function one(text, params = []) {
  const res = await pool.query(text, params);
  return res.rows[0] || null;
}

export async function migrate() {
  await pool.query(readSchema());
}

/** Deterministic cast hash, Farcaster-style: 0x + sha256 of the cast identity. */
export function castHash(parts) {
  const h = createHash("sha256");
  for (const p of parts) h.update(String(p ?? ""), "\u0000");
  return "0x" + h.digest("hex");
}

export function sha256(value) {
  return createHash("sha256").update(String(value)).digest("hex");
}

/** Postgres full-text-ish score used to rank the trending feed. */
export const TRENDING_SCORE = `(
  (2.0 * (select count(*) from reactions r where r.cast_hash = c.hash and r.kind = 'like')
 + 3.0 * (select count(*) from reactions r where r.cast_hash = c.hash and r.kind = 'recast')
 + 1.5 * (select count(*) from casts k where k.parent_hash = c.hash and not k.deleted))
  / power((extract(epoch from (now() - c.created_at)) / 3600.0) + 2.0, 1.2)
)`;
