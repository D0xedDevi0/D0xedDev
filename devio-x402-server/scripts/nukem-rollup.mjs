/**
 * D0xed Scan — daily usage rollup.
 *
 * Reads nukem-usage.log, builds a 24h aggregate, writes a dated summary to
 * data/usage-archive/rollup-YYYY-MM-DD.json, and rotates old lines (≤30d).
 *
 * Privacy: only the hashed-IP, lookup string, and verdict/score are touched.
 * No raw IPs or PII. Output is meant for Cody's daily Telegram digest.
 *
 * Run: node scripts/nukem-rollup.mjs
 */

import { writeFile, mkdir } from "fs/promises";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { readAll, rollup, rotate } from "../lib/nukem-telemetry.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = resolve(__dirname, "../data");
const ARCHIVE_DIR = resolve(DATA_DIR, "usage-archive");
const STAMP = new Date().toISOString().slice(0, 10);

async function main() {
  const since = new Date(Date.now() - 24 * 3600 * 1000);
  const events = await readAll();
  const summary = rollup(events, since);

  const outPath = resolve(ARCHIVE_DIR, `rollup-${STAMP}.json`);
  await mkdir(ARCHIVE_DIR, { recursive: true });
  await writeFile(outPath, JSON.stringify(summary, null, 2), "utf-8");

  const archived = await rotate(30);

  // Console summary (cron delivers stdout).
  const lines = [];
  lines.push(`🟦 D0XED SCAN — 24h USAGE ROLLUP (${STAMP})`);
  lines.push(`Events: ${summary.totalEvents} · Unique visitors: ${summary.uniqueVisitors}`);
  lines.push(`List views: ${summary.hits} · Scans: ${summary.scans} · Error rate: ${summary.errorRate}`);
  if (Object.keys(summary.verdicts).length) {
    lines.push(`Verdicts: ${Object.entries(summary.verdicts).map(([k, v]) => `${k}=${v}`).join(", ")}`);
  }
  if (summary.topTargets.length) {
    lines.push(`Top scan targets:`);
    for (const t of summary.topTargets) lines.push(`  • ${t.query} — ${t.count}x`);
  } else {
    lines.push(`Top scan targets: none`);
  }
  lines.push(`Archive lines rotated (>${30}d): ${archived}`);
  lines.push(`Summary written: ${outPath}`);
  console.log(lines.join("\n"));
}

main().catch((e) => {
  console.error("ROLLUP FAILED:", e.message);
  process.exit(1);
});
