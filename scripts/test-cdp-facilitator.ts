#!/usr/bin/env tsx
/**
 * test-cdp-facilitator — CDP Facilitator Connectivity & Auth Debugger
 *
 * Validates CDP JWT generation and tests connectivity to the CDP x402 facilitator.
 * Run this script to diagnose 401 Unauthorized errors on Base Mainnet.
 *
 * Usage:
 *   tsx scripts/test-cdp-facilitator.ts
 *   tsx scripts/test-cdp-facilitator.ts --network testnet
 *   tsx scripts/test-cdp-facilitator.ts --help
 */

import { parseArgs } from 'node:util';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import * as dotenv from 'dotenv';
import { generateJwt } from '@coinbase/cdp-sdk/auth';

dotenv.config({ path: resolve(process.cwd(), '.env') });

const USAGE = `
Usage: tsx scripts/test-cdp-facilitator.ts [options]

Tests CDP x402 facilitator connectivity and JWT authentication.

Options:
  --network <mainnet|testnet>  Network to test (default: mainnet)
  --verbose                    Show full request/response details
  --help                       Show this help message

Reads CDP credentials from:
  1. CDP_JWT_API_KEY_NAME + CDP_JWT_API_KEY_SECRET environment variables
  2. CDP_API_KEY.json file in the project root

Examples:
  # Test mainnet CDP facilitator (requires CDP credentials)
  tsx scripts/test-cdp-facilitator.ts

  # Test testnet (public facilitator, no auth needed)
  tsx scripts/test-cdp-facilitator.ts --network testnet
`;

const FACILITATORS = {
  mainnet: 'https://api.cdp.coinbase.com/platform/v2/x402',
  testnet: 'https://www.x402.org/facilitator',
};

function normalizePemKey(key: string): string {
  // Always replace literal \n (backslash + n) with actual newlines.
  // Safe because valid PEM keys never contain a literal backslash-n sequence.
  return key.replace(/\\n/g, '\n');
}

function loadCdpKey(): { name: string; privateKey: string } | null {
  if (process.env.CDP_JWT_API_KEY_NAME && process.env.CDP_JWT_API_KEY_SECRET) {
    return {
      name: process.env.CDP_JWT_API_KEY_NAME,
      privateKey: normalizePemKey(process.env.CDP_JWT_API_KEY_SECRET),
    };
  }
  const keyPath = resolve(process.cwd(), 'CDP_API_KEY.json');
  if (existsSync(keyPath)) {
    const raw = JSON.parse(readFileSync(keyPath, 'utf-8'));
    return {
      name: raw.name,
      privateKey: normalizePemKey(raw.privateKey),
    };
  }
  return null;
}

function validatePemKey(key: string): { valid: boolean; issues: string[] } {
  const issues: string[] = [];
  if (!key || key.trim().length === 0) {
    issues.push('Key is empty.');
    return { valid: false, issues };
  }
  if (!key.includes('-----BEGIN EC PRIVATE KEY-----') && !key.includes('-----BEGIN PRIVATE KEY-----')) {
    issues.push('Missing PEM header (-----BEGIN EC PRIVATE KEY----- or -----BEGIN PRIVATE KEY-----).');
  }
  if (!key.includes('-----END EC PRIVATE KEY-----') && !key.includes('-----END PRIVATE KEY-----')) {
    issues.push('Missing PEM footer (-----END EC PRIVATE KEY----- or -----END PRIVATE KEY-----).');
  }
  if (!key.includes('\n')) {
    issues.push('Key has no newline characters. Make sure literal \\n in .env is converted to real newlines.');
  }
  return { valid: issues.length === 0, issues };
}

type KeyAlgorithm = 'ec-explicit' | 'pkcs8' | 'openssh' | 'ed25519' | 'rsa' | 'unknown';

function detectKeyAlgorithm(key: string): KeyAlgorithm {
  if (!key) return 'unknown';
  if (key.includes('-----BEGIN EC PRIVATE KEY-----')) return 'ec-explicit';
  if (key.includes('-----BEGIN PRIVATE KEY-----')) return 'pkcs8';
  if (key.includes('-----BEGIN OPENSSH PRIVATE KEY-----')) return 'openssh';
  if (key.includes('-----BEGIN ED25519 PRIVATE KEY-----')) return 'ed25519';
  if (key.includes('-----BEGIN RSA PRIVATE KEY-----')) return 'rsa';
  return 'unknown';
}

function checkKeyAlgorithm(key: string): { ok: boolean; algorithm: KeyAlgorithm; message: string } {
  const algorithm = detectKeyAlgorithm(key);
  switch (algorithm) {
    case 'ec-explicit':
      return { ok: true, algorithm, message: '✅ EC (explicit) — correct format for ECDSA P-256 (ES256)' };
    case 'pkcs8':
      return { ok: true, algorithm, message: '✅ PKCS#8 — correct format (likely ECDSA P-256)' };
    case 'openssh':
      return {
        ok: false,
        algorithm,
        message:
          '❌ OpenSSH format — WRONG KEY TYPE! CDP requires ECDSA P-256 (ES256).\n' +
          '   OpenSSH keys are typically Ed25519 or RSA and will cause 401 errors.\n' +
          '   Fix: Regenerate your key in the CDP portal and select "ECDSA".',
      };
    case 'ed25519':
      return {
        ok: false,
        algorithm,
        message:
          '❌ Ed25519 — WRONG KEY TYPE! CDP requires ECDSA P-256 (ES256).\n' +
          '   Ed25519 keys produce JWTs that are cryptographically signed but REJECTED by CDP.\n' +
          '   Fix: Regenerate your key in the CDP portal and select "ECDSA".',
      };
    case 'rsa':
      return {
        ok: false,
        algorithm,
        message:
          '❌ RSA — WRONG KEY TYPE! CDP requires ECDSA P-256 (ES256), not RSA.\n' +
          '   Fix: Regenerate your key in the CDP portal and select "ECDSA".',
      };
    default:
      return {
        ok: false,
        algorithm,
        message:
          '⚠️  Unknown key type. Expected ECDSA P-256 (ES256).\n' +
          '   If you see 401 errors, ensure your key is ECDSA P-256 — not Ed25519 or RSA.',
      };
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      network: { type: 'string', default: 'mainnet' },
      verbose: { type: 'boolean', default: false },
      help: { type: 'boolean', default: false },
    },
  });

  if (values.help) {
    console.log(USAGE);
    process.exit(0);
  }

  const networkType = values.network === 'testnet' ? 'testnet' : 'mainnet';
  const facilitatorUrl = FACILITATORS[networkType];

  console.log('══════════════════════════════════════════════');
  console.log('🔍 CDP Facilitator Connectivity Test');
  console.log('══════════════════════════════════════════════');
  console.log(`🌐 Network:    ${networkType}`);
  console.log(`🏦 Facilitator: ${facilitatorUrl}`);
  console.log('');

  // Step 1: Load credentials
  console.log('STEP 1: Load CDP API credentials');
  console.log('──────────────────────────────────');

  const cdpKey = loadCdpKey();

  if (!cdpKey && networkType === 'testnet') {
    console.log('ℹ️  No CDP credentials required for testnet (public facilitator).');
  } else if (!cdpKey) {
    console.error('❌ No CDP credentials found.');
    console.error('   Set CDP_JWT_API_KEY_NAME and CDP_JWT_API_KEY_SECRET in your .env,');
    console.error('   or place a CDP_API_KEY.json file in the project root.');
    process.exit(1);
  } else {
    console.log(`✅ Credentials loaded`);
    console.log(`   Key name: ${cdpKey.name}`);
    const keyValidation = validatePemKey(cdpKey.privateKey);
    if (keyValidation.valid) {
      console.log(`   PEM key: ✅ Valid format`);
    } else {
      console.log(`   PEM key: ❌ Invalid format`);
      for (const issue of keyValidation.issues) {
        console.log(`     ⚠️  ${issue}`);
      }
    }
  }
  console.log('');

  // Step 1b: Key algorithm detection (mainnet only)
  if (networkType === 'mainnet' && cdpKey) {
    console.log('STEP 1b: Detect key algorithm');
    console.log('──────────────────────────────────');
    const algCheck = checkKeyAlgorithm(cdpKey.privateKey);
    console.log(`   Algorithm: ${algCheck.algorithm}`);
    for (const line of algCheck.message.split('\n')) {
      console.log(`   ${line.trim()}`);
    }
    if (!algCheck.ok) {
      console.error('');
      console.error('❌ Key type is wrong — cannot proceed. Fix the key type first.');
      console.error('   IMPORTANT: CDP x402 facilitator requires ECDSA P-256 (ES256).');
      console.error('   Ed25519 keys will generate valid JWTs locally but CDP will return 401.');
      console.error('   Regenerate your key at https://portal.cdp.coinbase.com and select "ECDSA".');
      process.exit(1);
    }
    console.log('');
  }

  // Step 2: Generate JWT (mainnet only)
  let jwt: string | null = null;
  if (networkType === 'mainnet' && cdpKey) {
    console.log('STEP 2: Generate CDP JWT');
    console.log('──────────────────────────────────');

    const keyValidation = validatePemKey(cdpKey.privateKey);
    if (!keyValidation.valid) {
      console.error('❌ Skipping JWT generation due to invalid key format.');
      console.error('   Fix the key format issues above and retry.');
      process.exit(1);
    }

    try {
      const urlObj = new URL(facilitatorUrl);
      jwt = await generateJwt({
        apiKeyId: cdpKey.name,
        apiKeySecret: cdpKey.privateKey,
        requestMethod: 'POST',
        requestHost: urlObj.hostname,
        requestPath: urlObj.pathname,
        expiresIn: 120,
      });

      const parts = jwt.split('.');
      if (parts.length === 3) {
        const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString());
        const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
        console.log('✅ JWT generated successfully');
        console.log('   Header:', JSON.stringify(header));
        console.log('   Payload (iss):', payload.iss || '(missing)');
        console.log('   Payload (sub):', payload.sub || '(missing)');
        console.log('   Payload (nbf):', payload.nbf ? new Date(payload.nbf * 1000).toISOString() : '(missing)');
        console.log('   Payload (exp):', payload.exp ? new Date(payload.exp * 1000).toISOString() : '(missing)');
        console.log('   Payload (uri):', payload.uri || '(missing)');
        if (values.verbose) {
          console.log('   Full JWT:', jwt);
        }
      } else {
        console.log('✅ JWT generated (unusual structure)');
      }
    } catch (err: any) {
      console.error('❌ JWT generation failed:', err.message);
      if (err.stack && values.verbose) console.error(err.stack);
      process.exit(1);
    }
    console.log('');
  }

  // Step 3: Test facilitator connectivity
  console.log('STEP 3: Test facilitator connectivity');
  console.log('──────────────────────────────────');

  // The x402 facilitator expects POST requests; we'll send a minimal probe
  const probeBody = JSON.stringify({
    x402Version: 1,
    scheme: 'exact',
    network: networkType === 'mainnet' ? 'eip155:8453' : 'eip155:84532',
    payload: {},
  });

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'User-Agent': 'D0xedDev-cdp-test/1.0',
  };

  if (jwt) {
    headers['Authorization'] = `Bearer ${jwt}`;
  }

  try {
    const start = Date.now();
    const response = await fetch(facilitatorUrl, {
      method: 'POST',
      headers,
      body: probeBody,
      signal: AbortSignal.timeout(15_000),
    });
    const elapsed = Date.now() - start;

    let body: any = null;
    const contentType = response.headers.get('content-type') || '';
    try {
      body = contentType.includes('json') ? await response.json() : await response.text();
    } catch {
      body = '(could not parse response body)';
    }

    console.log(`   HTTP ${response.status} ${response.statusText} (${elapsed}ms)`);

    if (response.status === 401) {
      console.error('❌ 401 Unauthorized — JWT authentication failed!');
      console.error('   Response body:', JSON.stringify(body, null, 2));
      console.error('');
      console.error('   Troubleshooting checklist:');
      console.error('   1. Verify CDP_JWT_API_KEY_NAME is the full key name,');
      console.error('      e.g.: organizations/{org_id}/apiKeys/{key_id}');
      console.error('   2. Verify CDP_JWT_API_KEY_SECRET is a valid EC private key in PEM format.');
      console.error('   3. Ensure the API key is enabled in the Coinbase CDP portal.');
      console.error('   4. Check that the key has x402 facilitator permissions.');
      console.error('   5. Verify your system clock is accurate (JWT timestamps are checked).');
      console.error('   6. WRONG KEY ALGORITHM — ensure your key is ECDSA P-256 (ES256),');
      console.error('      NOT Ed25519. Ed25519 keys cause silent 401 failures.');
      console.error('      Regenerate at https://portal.cdp.coinbase.com and select "ECDSA".');
    } else if (response.status === 400) {
      // 400 means auth passed but the probe body was invalid — that's expected
      console.log('✅ Facilitator reachable and authenticated (400 = auth OK, probe body invalid — expected)');
      if (values.verbose) console.log('   Response:', JSON.stringify(body, null, 2));
    } else if (response.status >= 200 && response.status < 300) {
      console.log('✅ Facilitator reachable and responded with success');
      if (values.verbose) console.log('   Response:', JSON.stringify(body, null, 2));
    } else {
      console.log(`⚠️  Unexpected status ${response.status}`);
      console.log('   Response:', JSON.stringify(body, null, 2));
    }
  } catch (err: any) {
    console.error('❌ Network error:', err.message);
    if (err.stack && values.verbose) console.error(err.stack);
    process.exit(1);
  }

  console.log('');
  console.log('══════════════════════════════════════════════');
  console.log('Done. If all steps passed, CDP auth should work.');
  console.log('Start the server with: X402_NETWORK=mainnet npx tsx devio-x402-server/index.js');
  console.log('══════════════════════════════════════════════');
}

main().catch((err) => {
  console.error('Unexpected error:', err.message);
  process.exit(1);
});
