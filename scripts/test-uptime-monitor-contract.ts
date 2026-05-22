#!/usr/bin/env tsx
/**
 * Contract tests for the GitHub Actions uptime monitor.
 *
 * The frontend apex domain intentionally redirects to the canonical www host;
 * the monitor must follow redirects and should probe a URL that resolves to a
 * successful 2xx response instead of filing an issue for a healthy redirect.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

const workflowPath = resolve(process.cwd(), '.github/workflows/uptime-monitor.yml');
const workflow = readFileSync(workflowPath, 'utf8');

assert(
  /curl\b[^\n]*\s-L\s/.test(workflow) || /curl\b[^\n]*\s--location\s/.test(workflow),
  'uptime monitor curl command must follow redirects with -L/--location',
);

assert(
  workflow.includes('check_endpoint "Frontend"  "https://www.d0xeddev.com"'),
  'uptime monitor must check the canonical www frontend URL to avoid apex 307 false positives',
);

assert(
  workflow.includes('check_endpoint "x402-API"  "https://api.d0xeddev.com/health"'),
  'uptime monitor must still check the x402 API health endpoint',
);

console.log('✅ uptime monitor contract passed');
