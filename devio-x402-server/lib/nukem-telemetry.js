/**
 * 🟦 NOT SO BASED — privacy-safe usage telemetry
 *
 * Minimal, disclosed operational logging for the D0xed Scan feature.
 * Purpose: spot abuse + repeat-offender patterns, support the daily rollup.
 *
 * What we record (and why):
 *   - ts         → when (for time-series + rotation)
 *   - ipHash     → SHA-256 of IP + salt. NOT the raw IP. Repeat-offender
 *                  detection across days needs a stable key, so the salt is
 *                  fixed per deployment (env USAGE_LOG_SALT or built-in).
 *   - path       → which endpoint was hit (operational signal only)
 *   - method     → HTTP method
 *   - status     → response code (error-rate monitoring)
 *   - kind       → 'hit' (generic) | 'scan' (D0xed Scan result)
 *   - query      → ONLY for scans: the normalized wallet/handle/token looked up
 *                  (this is the intel — repeat lookups of the same target)
 *   - verdict    → ONLY for scans: NOT_SO_BASED / SUSPICIOUS / WATCH / CLEAN
 *   - score      → ONLY for scans: 0..100 risk score
 *
 * What we NEVER record: raw IPs, request bodies, cookies, auth headers,
 * wallet signatures, private keys, personal messages, or any PII beyond the
 * lookup string the user themselves submitted to the scan.
 *
 * Retention: rotated daily by the rollup cron; archive kept ≤ 30 days.
 */

import { appendFile, readFile, writeFile, mkdir, rename } from "fs/promises";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { createHash } from "crypto";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = resolve(__dirname, "../data");
const LOG_PATH = resolve(DATA_DIR, "nukem-usage.log");
const ARCHIVE_DIR = resolve(DATA_DIR, "usage-archive");

// Fixed salt so repeat-offender detection works across rotations.
const SALT = process.env.USAGE_LOG_SALT || "d0xeddev-nukem-usage-v1";

export function hashIp(ip) {
  if (!ip) return "unknown";
  return createHash("sha256").update(`${ip}:${SALT}`).digest("hex").slice(0, 24);
}

async function ensureDir() {
  await mkdir(DATA_DIR, { recursive: true });
  await mkdir(ARCHIVE_DIR, { recursive: true });
}

export async function recordHit({ ip, path, method, status }) {
  await ensureDir();
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    kind: "hit",
    ipHash: hashIp(ip),
    path,
    method: method || "GET",
    status: status || 0,
  });
  await appendFile(LOG_PATH, line + "\n", "utf-8");
}

export async function recordScan({ ip, query, verdict, score }) {
  await ensureDir();
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    kind: "scan",
    ipHash: hashIp(ip),
    query: String(query || "").slice(0, 120),
    verdict: verdict || "UNKNOWN",
    score: typeof score === "number" ? score : null,
  });
  await appendFile(LOG_PATH, line + "\n", "utf-8");
}

/** Read all lines parsed as objects (skips malformed). */
export async function readAll() {
  try {
    const raw = await readFile(LOG_PATH, "utf-8");
    return raw
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        try {
          return JSON.parse(l);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * Roll up events since `since` (Date). Returns aggregate stats.
 */
export function rollup(events, since) {
  const window = events.filter((e) => new Date(e.ts) >= since);
  const hits = window.filter((e) => e.kind === "hit");
  const scans = window.filter((e) => e.kind === "scan");

  const uniqueIps = new Set(window.map((e) => e.ipHash)).size;
  const byPath = {};
  for (const h of hits) byPath[h.path] = (byPath[h.path] || 0) + 1;
  const errHits = hits.filter((h) => h.status >= 400).length;

  const verdicts = {};
  for (const s of scans) verdicts[s.verdict] = (verdicts[s.verdict] || 0) + 1;

  // Top repeat scan targets.
  const targets = {};
  for (const s of scans) {
    if (!s.query) continue;
    targets[s.query] = (targets[s.query] || 0) + 1;
  }
  const topTargets = Object.entries(targets)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([query, count]) => ({ query, count }));

  return {
    windowStart: since.toISOString(),
    windowEnd: new Date().toISOString(),
    totalEvents: window.length,
    uniqueVisitors: uniqueIps,
    hits: hits.length,
    scans: scans.length,
    errorRate: hits.length ? (errHits / hits.length).toFixed(3) : "0.000",
    byPath,
    verdicts,
    topTargets,
  };
}

/**
 * Rotate: move lines older than `retainDays` into a dated archive file.
 * Returns count of lines archived.
 */
export async function rotate(retainDays = 30) {
  const all = await readAll();
  const cutoff = Date.now() - retainDays * 24 * 3600 * 1000;
  const keep = all.filter((e) => new Date(e.ts).getTime() >= cutoff);
  const archive = all.filter((e) => new Date(e.ts).getTime() < cutoff);
  if (archive.length === 0) return 0;

  const stamp = new Date().toISOString().slice(0, 10);
  await writeFile(
    resolve(ARCHIVE_DIR, `usage-${stamp}.log`),
    archive.map((e) => JSON.stringify(e)).join("\n") + "\n",
    "utf-8",
  );
  await writeFile(LOG_PATH, keep.map((e) => JSON.stringify(e)).join("\n") + "\n", "utf-8");
  return archive.length;
}
