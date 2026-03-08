#!/usr/bin/env tsx
/**
 * health-check.ts — Unified Health Check Aggregator
 *
 * Hits all local health endpoints (ports 4020, 5001, 5050) and the public
 * endpoints, then outputs a structured pass/fail summary with response times.
 *
 * Designed to be called from cron, CI, or the uptime monitor.
 *
 * Usage:
 *   npx tsx scripts/health-check.ts             # All endpoints
 *   npx tsx scripts/health-check.ts --json      # JSON output to stdout
 *   npx tsx scripts/health-check.ts --local     # Local endpoints only
 *   npx tsx scripts/health-check.ts --public    # Public endpoints only
 *
 * Exit codes:
 *   0 — all checked endpoints healthy
 *   1 — one or more endpoints failed
 */

import { parseArgs } from 'node:util';

// ─── CLI Args ─────────────────────────────────────────────────────────────────

const { values } = parseArgs({
  args: process.argv.slice(2),
  options: {
    json:    { type: 'boolean', default: false },
    local:   { type: 'boolean', default: false },
    public:  { type: 'boolean', default: false },
    timeout: { type: 'string',  default: '30'  },
    help:    { type: 'boolean', short: 'h', default: false },
  },
  strict: false,
});

if (values.help) {
  console.log(`
Usage: npx tsx scripts/health-check.ts [options]

Options:
  --json      Output structured JSON to stdout (errors go to stderr)
  --local     Check local endpoints only (ports 4020, 5001, 5050)
  --public    Check public endpoints only (api.d0xeddev.com, d0xeddev.com)
  --timeout   Per-request timeout in seconds (default: 30)
  --help, -h  Show this help message

Exit codes:
  0 — all endpoints healthy
  1 — one or more endpoints failed
`);
  process.exit(0);
}

// ─── Colours (TTY only, only for stderr) ─────────────────────────────────────

const isTTY = process.stderr.isTTY;
const GREEN  = isTTY ? '\x1b[0;32m'  : '';
const YELLOW = isTTY ? '\x1b[1;33m'  : '';
const RED    = isTTY ? '\x1b[0;31m'  : '';
const CYAN   = isTTY ? '\x1b[0;36m'  : '';
const BOLD   = isTTY ? '\x1b[1m'     : '';
const NC     = isTTY ? '\x1b[0m'     : '';

// ─── Types ────────────────────────────────────────────────────────────────────

interface EndpointResult {
  name:          string;
  url:           string;
  scope:         'local' | 'public';
  status:        'pass' | 'fail' | 'skip';
  http_code:     number | null;
  elapsed_ms:    number;
  error?:        string;
}

interface HealthReport {
  checked_at: string;
  timeout_ms: number;
  results:    EndpointResult[];
  summary: {
    total:   number;
    pass:    number;
    fail:    number;
    skip:    number;
  };
  overall: 'pass' | 'fail';
}

// ─── Endpoint definitions ─────────────────────────────────────────────────────

const LOCAL_ENDPOINTS = [
  { name: 'x402-server (4020)',    url: 'http://localhost:4020/health', scope: 'local' as const },
  { name: 'ml-server (5001)',      url: 'http://localhost:5001/health',  scope: 'local' as const },
  { name: 'ml-inference (5050)',   url: 'http://localhost:5050/health',  scope: 'local' as const },
];

const PUBLIC_ENDPOINTS = [
  { name: 'x402-API (public)',     url: 'https://api.d0xeddev.com/health', scope: 'public' as const },
  { name: 'Frontend (public)',     url: 'https://d0xeddev.com',            scope: 'public' as const },
];

// ─── HTTP check ───────────────────────────────────────────────────────────────

const rawTimeout = parseInt(String(values.timeout ?? '30'), 10);
const timeoutMs = (isNaN(rawTimeout) || rawTimeout <= 0 ? 30 : rawTimeout) * 1000;

async function checkEndpoint(
  name: string,
  url: string,
  scope: 'local' | 'public',
): Promise<EndpointResult> {
  const start = Date.now();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'Accept': 'application/json, text/plain, */*' },
    });
    clearTimeout(timer);
    const elapsed = Date.now() - start;

    if (res.ok) {
      return { name, url, scope, status: 'pass', http_code: res.status, elapsed_ms: elapsed };
    }
    return { name, url, scope, status: 'fail', http_code: res.status, elapsed_ms: elapsed, error: `HTTP ${res.status}` };
  } catch (e: unknown) {
    clearTimeout(timer);
    const elapsed = Date.now() - start;
    const isTimeout = (e instanceof Error) && e.name === 'AbortError';
    const errorMsg  = isTimeout
      ? `Timed out after ${timeoutMs}ms`
      : (e instanceof Error ? e.message : String(e));
    return { name, url, scope, status: 'fail', http_code: null, elapsed_ms: elapsed, error: errorMsg };
  }
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  const checkLocal  = !values.public || values.local;
  const checkPublic = !values.local  || values.public;

  const toCheck: Array<{ name: string; url: string; scope: 'local' | 'public' }> = [
    ...(checkLocal  ? LOCAL_ENDPOINTS  : []),
    ...(checkPublic ? PUBLIC_ENDPOINTS : []),
  ];

  if (!values.json) {
    process.stderr.write(`${BOLD}${CYAN}D0xedDev — Health Check Aggregator${NC}\n`);
    process.stderr.write(`  Checking ${toCheck.length} endpoint(s)…  timeout=${timeoutMs}ms\n\n`);
  }

  const results = await Promise.all(
    toCheck.map(({ name, url, scope }) => checkEndpoint(name, url, scope)),
  );

  const report: HealthReport = {
    checked_at: new Date().toISOString(),
    timeout_ms: timeoutMs,
    results,
    summary: {
      total: results.length,
      pass:  results.filter(r => r.status === 'pass').length,
      fail:  results.filter(r => r.status === 'fail').length,
      skip:  results.filter(r => r.status === 'skip').length,
    },
    overall: results.some(r => r.status === 'fail') ? 'fail' : 'pass',
  };

  // ─── Human-readable output (stderr) ─────────────────────────────────────────

  if (!values.json) {
    for (const r of report.results) {
      const icon   = r.status === 'pass' ? `${GREEN}[PASS]${NC}` : `${RED}[FAIL]${NC}`;
      const timing = `${r.elapsed_ms}ms`;
      const code   = r.http_code !== null ? `  HTTP ${r.http_code}` : '';
      const detail = r.error ? `  — ${YELLOW}${r.error}${NC}` : '';
      process.stderr.write(`  ${icon} ${r.name.padEnd(26)} ${timing.padStart(8)}${code}${detail}\n`);
    }

    process.stderr.write('\n');

    if (report.overall === 'pass') {
      process.stderr.write(`${GREEN}[OK]${NC}    All ${report.summary.total} endpoint(s) healthy.\n`);
    } else {
      process.stderr.write(`${RED}[FAIL]${NC}  ${report.summary.fail}/${report.summary.total} endpoint(s) failed.\n`);
    }

    process.stderr.write('\n');
  }

  // ─── JSON output (stdout, always) ────────────────────────────────────────────

  if (values.json) {
    console.log(JSON.stringify(report, null, 2));
  }

  // ─── Exit code ───────────────────────────────────────────────────────────────

  process.exit(report.overall === 'pass' ? 0 : 1);
}

main().catch((e: unknown) => {
  process.stderr.write(`${RED}[ERROR]${NC} Unexpected error: ${e instanceof Error ? e.message : String(e)}\n`);
  process.exit(1);
});
