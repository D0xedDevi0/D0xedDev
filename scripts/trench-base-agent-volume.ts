#!/usr/bin/env tsx
/**
 * Base Agent-Narrative Volume Snapshot
 * Pulls top Base DEX pools by 24h volume (GeckoTerminal, no API key) and
 * computes aggregate 24h volume + pool count for "agent economy" named
 * pairs (Claude / OpenAI / agent / GPT / virtuals / neural / eliza / game).
 *
 * Writes a snapshot to skills/trench-radar/data/base-agent-volume.json
 * which the trench-radar digest reads to cite REAL onchain trench data
 * instead of vibes. Read-only. No auth required.
 */
import { writeFileSync, mkdirSync } from 'fs';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

// Load the populated D0xedDev env explicitly (fallback to .env if present).
dotenv.config({ path: resolve(process.cwd(), '.env.d0xeddev_populated') });
dotenv.config();

const KEYWORDS = [
  'claude', 'openai', 'agent', 'gpt', 'virtual', 'neural',
  'eliza', 'g.a.m.e', 'ai agent', 'autonomous',
];
const OUT = resolve(process.cwd(), 'skills/trench-radar/data/base-agent-volume.json');

async function main() {
  // GeckoTerminal paginates at 20 pools/page and does NOT support page[size]
  // (it 500s). Scan up to 5 pages (100 pools) so agent-narrative pools (rare
  // in the top-20) are actually captured instead of a misleading $0 snapshot.
  // Rapid consecutive requests get rate-limited (HTTP 429), so pace them.
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const allRows: any[] = [];
  for (const p of [1, 2, 3, 4, 5]) {
    if (p > 1) await sleep(2000); // stay under GeckoTerminal rate limits
    try {
      const res = await fetch(
        `https://api.geckoterminal.com/api/v2/networks/base/pools?page=${p}&sort=h24_volume_usd_desc`,
        { headers: { accept: 'application/json' } },
      );
      if (!res.ok) {
        console.error(`gecko page ${p} failed: HTTP ${res.status} (continuing with ${allRows.length} pools)`);
        break; // stop paging on any HTTP error; collected data still valid
      }
      const d = (await res.json()) as any;
      const rows: any[] = d.data ?? [];
      allRows.push(...rows);
      if (rows.length < 20) break; // last page reached
    } catch {
      break; // paging is best-effort
    }
  }

  let totalVol = 0;
  let count = 0;
  const top: any[] = [];

  for (const r of allRows) {
    const a = r.attributes ?? {};
    const name = (a.name || '').toLowerCase();
    if (KEYWORDS.some((k) => name.includes(k))) {
      const v = parseFloat(a.volume_usd?.h24 ?? '0') || 0;
      totalVol += v;
      count++;
      if (top.length < 5) {
        top.push({ name: a.name, symbol: a.symbol, vol24h: Math.round(v) });
      }
    }
  }

  const snap = {
    fetchedAt: new Date().toISOString(),
    network: 'base',
    agentPoolCount: count,
    agentPoolVol24hUsd: Math.round(totalVol),
    topAgentPools: top,
    scannedPools: allRows.length,
  };

  mkdirSync(resolve(OUT, '..'), { recursive: true });
  writeFileSync(OUT, JSON.stringify(snap, null, 2));

  const volM = (totalVol / 1e6).toFixed(1);
  const topSym = top.map((t) => t.symbol).join('/');
  console.log(
    `Base agent-narrative pairs: ${count} pools, $${volM}M 24h vol` +
      (topSym ? ` (top: ${topSym})` : ''),
  );
}

main().catch((e) => {
  console.error('err', e?.message ?? e);
  process.exit(1);
});
