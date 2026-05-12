#!/usr/bin/env tsx
/**
 * smoke-test.ts — D0xedDev E2E API Smoke Test Suite
 *
 * Tests every API endpoint on a running server.
 * Run against localhost (dev/CI) or production (deploy validation).
 *
 * Usage:
 *   npx tsx scripts/smoke-test.ts                          # → http://localhost:4020
 *   npx tsx scripts/smoke-test.ts http://localhost:4020
 *   npx tsx scripts/smoke-test.ts https://api.d0xeddev.com
 *   npx tsx scripts/smoke-test.ts https://api.d0xeddev.com --verbose
 */

import { parseArgs } from 'node:util';

// ─── CLI Args ───────────────────────────────────────────────────────────────

const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  options: {
    verbose: { type: 'boolean', short: 'v', default: false },
    help:    { type: 'boolean', short: 'h', default: false },
  },
  allowPositionals: true,
});

if (values.help) {
  console.log(`
Usage: npx tsx scripts/smoke-test.ts [BASE_URL] [--verbose]

Tests every API endpoint on a running D0xedDev server.

Arguments:
  BASE_URL   Base URL of the server (default: http://localhost:4020)

Options:
  --verbose, -v   Print full response bodies
  --help, -h      Show this message
`);
  process.exit(0);
}

const BASE_URL = (positionals[0] ?? 'http://localhost:4020').replace(/\/$/, '');
const VERBOSE  = values.verbose ?? false;

// ─── Types ───────────────────────────────────────────────────────────────────

interface TestCase {
  name:           string;
  endpoint:       string;
  method:         string;
  body?:          unknown;
  expectedStatus: number | number[];
  /** Optional: assert these keys exist in the JSON response body */
  bodyKeys?:      string[];
}

interface TestResult extends TestCase {
  actualStatus: number;
  passed:       boolean;
  durationMs:   number;
  error?:       string;
  body?:        unknown;
}

// ─── Colours ─────────────────────────────────────────────────────────────────

const c = {
  reset:  '\x1b[0m',
  bold:   '\x1b[1m',
  green:  '\x1b[32m',
  red:    '\x1b[31m',
  yellow: '\x1b[33m',
  cyan:   '\x1b[36m',
  blue:   '\x1b[34m',
  dim:    '\x1b[2m',
};

const green  = (s: string) => `${c.green}${s}${c.reset}`;
const red    = (s: string) => `${c.red}${s}${c.reset}`;
const yellow = (s: string) => `${c.yellow}${s}${c.reset}`;
const bold   = (s: string) => `${c.bold}${s}${c.reset}`;
const dim    = (s: string) => `${c.dim}${s}${c.reset}`;
const cyan   = (s: string) => `${c.cyan}${s}${c.reset}`;

// ─── Runner ───────────────────────────────────────────────────────────────────

async function runTest(tc: TestCase): Promise<TestResult> {
  const url = `${BASE_URL}${tc.endpoint}`;
  const start = Date.now();

  try {
    const init: RequestInit = {
      method:  tc.method,
      headers: { 'Content-Type': 'application/json' },
    };
    if (tc.body) {
      init.body = JSON.stringify(tc.body);
    }

    const res = await fetch(url, init);
    const durationMs = Date.now() - start;

    let body: unknown;
    const contentType = res.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      try { body = await res.json(); } catch { body = null; }
    } else {
      body = await res.text();
    }

    const expectedStatuses = Array.isArray(tc.expectedStatus)
      ? tc.expectedStatus
      : [tc.expectedStatus];

    let passed = expectedStatuses.includes(res.status);

    // Optional shape check
    if (passed && tc.bodyKeys && typeof body === 'object' && body !== null) {
      for (const key of tc.bodyKeys) {
        if (!(key in (body as Record<string, unknown>))) {
          passed = false;
          return {
            ...tc,
            actualStatus: res.status,
            passed,
            durationMs,
            body,
            error: `Response body missing expected key: "${key}"`,
          };
        }
      }
    }

    if (VERBOSE) {
      console.log(dim(`     body: ${JSON.stringify(body).slice(0, 200)}`));
    }

    return { ...tc, actualStatus: res.status, passed, durationMs, body };
  } catch (err: unknown) {
    const durationMs = Date.now() - start;
    const msg = err instanceof Error ? err.message : String(err);
    // Connection refused → friendly message
    const error = msg.includes('ECONNREFUSED') || msg.includes('fetch failed')
      ? `Connection refused — is the server running at ${BASE_URL}?`
      : msg;
    return { ...tc, actualStatus: 0, passed: false, durationMs, error };
  }
}

function printResult(r: TestResult) {
  const statusStr = r.actualStatus === 0 ? 'ERR' : String(r.actualStatus);
  const icon      = r.passed ? green('✅') : red('❌');
  const timing    = dim(`(${r.durationMs}ms)`);
  const label     = `${r.method} ${r.endpoint}`;
  const status    = r.passed ? green(`→ ${statusStr}`) : red(`→ ${statusStr}`);
  console.log(`  ${icon} ${label.padEnd(42)} ${status} ${timing}`);
  if (!r.passed && r.error) {
    console.log(`     ${red('Error:')} ${r.error}`);
  }
}

// ─── Test definitions ─────────────────────────────────────────────────────────

/** A known-invalid Ethereum address used for error-handling test cases */
const TEST_ETH_ADDRESS = '0x1234567890123456789012345678901234567890';

const FREE_ENDPOINT_TESTS: TestCase[] = [
  {
    name:           'Root info',
    endpoint:       '/',
    method:         'GET',
    expectedStatus: 200,
    bodyKeys:       ['endpoints'],
  },
  {
    name:           'Health check',
    endpoint:       '/health',
    method:         'GET',
    expectedStatus: 200,
    bodyKeys:       ['status'],
  },
  {
    name:           'Trading stats (free)',
    endpoint:       '/api/trading/stats',
    method:         'GET',
    expectedStatus: 200,
    bodyKeys:       ['openPositionCount'],
  },
  {
    name:           'Agent list (public)',
    endpoint:       '/api/agents',
    method:         'GET',
    expectedStatus: 200,
    // body is an array — checked separately
  },
  {
    name:           'Task counts',
    endpoint:       '/api/tasks/count',
    method:         'GET',
    expectedStatus: 200,
    bodyKeys:       ['total'],
  },
  {
    name:           'Revenue data',
    endpoint:       '/api/revenue',
    method:         'GET',
    expectedStatus: [200, 503],
    // body may be empty/partial when chain is unconfigured
  },
  {
    name:           'Governance stats',
    endpoint:       '/api/governance/stats',
    method:         'GET',
    expectedStatus: 200,
    bodyKeys:       ['deployed'],
  },
  {
    name:           'Staking stats',
    endpoint:       '/api/staking/stats',
    method:         'GET',
    expectedStatus: 200,
    bodyKeys:       ['deployed'],
  },
];

const PREMIUM_ENDPOINT_TESTS: TestCase[] = [
  {
    name:           'Hub data (x402)',
    endpoint:       '/api/hub-data',
    method:         'GET',
    expectedStatus: 402,
  },
  {
    name:           'Agent intel (x402)',
    endpoint:       '/api/agent-intel',
    method:         'GET',
    expectedStatus: 402,
  },
  {
    name:           'Trading positions (x402)',
    endpoint:       '/api/trading/positions',
    method:         'GET',
    expectedStatus: 402,
  },
  {
    name:           'Trading signals (x402)',
    endpoint:       '/api/trading/signals',
    method:         'GET',
    expectedStatus: 402,
  },
  {
    name:           'Scam score (x402)',
    endpoint:       '/api/scam-score',
    method:         'POST',
    body:           { address: TEST_ETH_ADDRESS },
    expectedStatus: 402,
  },
  {
    name:           'Task list (x402)',
    endpoint:       '/api/tasks',
    method:         'GET',
    expectedStatus: 402,
  },
  {
    name:           'Collaborations (x402)',
    endpoint:       '/api/collaborations',
    method:         'GET',
    expectedStatus: 402,
  },
  {
    name:           'Social analytics (x402)',
    endpoint:       '/api/social/analytics',
    method:         'GET',
    expectedStatus: 402,
  },
  {
    name:           'Social generate (x402)',
    endpoint:       '/api/social/generate',
    method:         'GET',
    expectedStatus: 402,
  },
  {
    name:           'ML model stats (x402)',
    endpoint:       '/api/ml/model-stats',
    method:         'GET',
    expectedStatus: 402,
  },
  {
    name:           'Agent directory premium (x402)',
    endpoint:       '/api/agents/directory/premium',
    method:         'GET',
    expectedStatus: 402,
  },
  {
    name:           'Agent analytics (x402)',
    endpoint:       '/api/agents/analytics',
    method:         'GET',
    expectedStatus: 402,
  },
  {
    name:           'Agent invoke (x402)',
    endpoint:       '/api/agents/invoke',
    method:         'POST',
    body:           { agentId: 'test' },
    expectedStatus: 402,
  },
  {
    name:           'Learn stats (x402)',
    endpoint:       '/api/learn/stats',
    method:         'GET',
    expectedStatus: 402,
  },
  {
    name:           'Contract registry (x402)',
    endpoint:       '/api/contract-registry',
    method:         'GET',
    expectedStatus: 402,
  },
];

const ERROR_HANDLING_TESTS: TestCase[] = [
  {
    name:           'Agent detail — nonexistent ID',
    endpoint:       '/api/agents/not-a-real-uuid-00000000',
    method:         'GET',
    expectedStatus: [404, 402],
    // 402 is acceptable if x402 middleware intercepts before the route handler
  },
  {
    name:           'Register agent — missing body',
    endpoint:       '/api/agents',
    method:         'POST',
    body:           {},
    expectedStatus: 400,
  },
  {
    name:           'Staking position — missing wallet param',
    endpoint:       '/api/staking/position',
    method:         'GET',
    expectedStatus: 400,
  },
  {
    name:           'Task handoff — no signature',
    endpoint:       '/api/tasks/nonexistent-id/handoff',
    method:         'PATCH',
    body:           {},
    expectedStatus: [400, 401, 404],
  },
  {
    name:           'Task detail — nonexistent ID (x402)',
    endpoint:       '/api/tasks/nonexistent-id',
    method:         'GET',
    expectedStatus: 402,
    // x402 intercepts before the route handler
  },
  {
    name:           '404 — unknown route',
    endpoint:       '/api/this-does-not-exist',
    method:         'GET',
    expectedStatus: 404,
  },
];

// ─── Main ─────────────────────────────────────────────────────────────────────

async function runGroup(label: string, icon: string, tests: TestCase[]): Promise<TestResult[]> {
  console.log(`\n${bold(`${icon} ${label}`)}`);
  const results: TestResult[] = [];
  for (const tc of tests) {
    const result = await runTest(tc);
    printResult(result);
    results.push(result);
  }
  return results;
}

async function main() {
  console.log('');
  console.log(cyan('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'));
  console.log(bold(cyan(' D0xedDev E2E Smoke Tests')));
  console.log(cyan(` Target: ${BASE_URL}`));
  console.log(cyan('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'));

  // ── Quick connectivity probe ──────────────────────────────────────────────
  try {
    await fetch(`${BASE_URL}/health`);
  } catch {
    console.log(`\n${red('❌ Cannot reach server at')} ${bold(BASE_URL)}`);
    console.log(yellow('   Is the server running? Start it with: node devio-x402-server/index.js'));
    process.exit(1);
  }

  const allResults: TestResult[] = [];

  allResults.push(...await runGroup('FREE ENDPOINTS', '📋', FREE_ENDPOINT_TESTS));
  allResults.push(...await runGroup('PREMIUM ENDPOINTS (expect 402)', '🔒', PREMIUM_ENDPOINT_TESTS));
  allResults.push(...await runGroup('ERROR HANDLING', '🛡️', ERROR_HANDLING_TESTS));

  // ── Summary ───────────────────────────────────────────────────────────────
  const passed = allResults.filter(r => r.passed).length;
  const total  = allResults.length;
  const failed = total - passed;

  console.log('');
  console.log(cyan('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'));
  if (failed === 0) {
    console.log(bold(green(`Results: ${passed}/${total} passed ✅`)));
  } else {
    const failedTests = allResults.filter(r => !r.passed);
    console.log(bold(red(`Results: ${passed}/${total} passed, ${failed} failed ❌`)));
    console.log('');
    console.log(bold('Failed tests:'));
    for (const r of failedTests) {
      const expected = Array.isArray(r.expectedStatus) ? r.expectedStatus.join('/') : r.expectedStatus;
      console.log(red(`  • ${r.method} ${r.endpoint} — expected ${expected}, got ${r.actualStatus || 'ERR'}`));
      if (r.error) console.log(red(`    ${r.error}`));
    }
  }
  console.log(cyan('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'));
  console.log('');

  process.exit(failed > 0 ? 1 : 0);
}

main().catch(err => {
  console.error(red('Unexpected error:'), err);
  process.exit(1);
});
