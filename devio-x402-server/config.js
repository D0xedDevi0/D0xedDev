/**
 * Server configuration — network, payment, and CDP credentials.
 * Loads .env and exports all shared constants so that route / middleware
 * modules can import them without re-reading env vars.
 */

import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { existsSync, readFileSync } from 'fs';
import { x402ResourceServer } from '@x402/express';
import { ExactEvmScheme } from '@x402/evm/exact/server';
import { HTTPFacilitatorClient } from '@x402/core/server';
import { generateJwt } from '@coinbase/cdp-sdk/auth';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '../.env') });

export const NETWORKS = {
  mainnet: {
    caip2: 'eip155:8453',
    name: 'Base Mainnet',
    facilitator: 'https://api.cdp.coinbase.com/platform/v2/x402',
    requiresAuth: true,
  },
  testnet: {
    caip2: 'eip155:84532',
    name: 'Base Sepolia (Testnet)',
    facilitator: 'https://www.x402.org/facilitator',
    requiresAuth: false,
  },
};

export const networkType = process.env.X402_NETWORK === 'mainnet' ? 'mainnet' : 'testnet';
export const networkConfig = NETWORKS[networkType];
export const NETWORK = networkConfig.caip2;
export const FACILITATOR_URL = networkConfig.facilitator;

// 🛡️ Critical wallet addresses — no hardcoded fallbacks. Fail fast if misconfigured.
// Note: ES module evaluation is hoisted, so these checks run before lib/env-validator.js
// is invoked by index.js. They are the first line of defense for wallet misconfiguration.
if (!process.env.X402_PAYMENT_ADDRESS) {
  throw new Error(
    '❌ X402_PAYMENT_ADDRESS environment variable is required. ' +
    'Set it in your .env file to the payment recipient wallet address. ' +
    'Never rely on a hardcoded fallback — misconfiguration should fail loudly.'
  );
}
if (!process.env.ADMIN_WALLET) {
  throw new Error(
    '❌ ADMIN_WALLET environment variable is required. ' +
    'Set it in your .env file to the admin wallet address. ' +
    'Never rely on a hardcoded fallback — misconfiguration should fail loudly.'
  );
}

export const payTo = process.env.X402_PAYMENT_ADDRESS;
export const ADMIN_WALLET = process.env.ADMIN_WALLET;

// --- Key type detection helper ---
// Returns 'ec-explicit' | 'pkcs8' | 'openssh' | 'ed25519' | 'rsa' | 'unknown'
function detectPemKeyType(pem) {
  if (!pem) return 'unknown';
  if (pem.includes('-----BEGIN EC PRIVATE KEY-----')) return 'ec-explicit';
  if (pem.includes('-----BEGIN PRIVATE KEY-----')) return 'pkcs8';
  if (pem.includes('-----BEGIN OPENSSH PRIVATE KEY-----')) return 'openssh';
  if (pem.includes('-----BEGIN ED25519 PRIVATE KEY-----')) return 'ed25519';
  if (pem.includes('-----BEGIN RSA PRIVATE KEY-----')) return 'rsa';
  return 'unknown';
}

// --- Gracefully load CDP API key (env vars first, then JSON file) ---
let cdpKey = null;
/** Cached key type detected at startup — avoids re-scanning the PEM on every request. */
let _cdpKeyType = 'unknown';
if (networkConfig.requiresAuth) {
  if (process.env.CDP_JWT_API_KEY_NAME && process.env.CDP_JWT_API_KEY_SECRET) {
    const rawSecret = process.env.CDP_JWT_API_KEY_SECRET;
    // Normalize PEM key: replace literal \n with real newlines.
    const normalizedSecret = rawSecret.replace(/\\n/g, '\n');
    cdpKey = {
      name: process.env.CDP_JWT_API_KEY_NAME,
      privateKey: normalizedSecret,
    };
    console.log(`🔑 CDP key loaded from environment variables.`);
  } else {
    const cdpKeyPath = resolve(__dirname, '../CDP_API_KEY.json');
    if (existsSync(cdpKeyPath)) {
      const rawKey = JSON.parse(readFileSync(cdpKeyPath, 'utf-8'));
      cdpKey = {
        name: rawKey.name,
        // Normalize PEM key: replace literal \n with real newlines.
        privateKey: (rawKey.privateKey || '').replace(/\\n/g, '\n'),
      };
      console.log(`🔑 CDP key loaded from CDP_API_KEY.json.`);
    } else {
      console.warn(`⚠️  CDP_API_KEY.json not found and CDP_JWT_API_KEY_NAME/CDP_JWT_API_KEY_SECRET not set. JWT auth will fail.`);
    }
  }

  // --- Key type validation at startup ---
  if (cdpKey) {
    const keyType = detectPemKeyType(cdpKey.privateKey);
    _cdpKeyType = keyType; // cache for use in createAuthHeaders hot path
    if (keyType === 'openssh' || keyType === 'ed25519') {
      console.error(`❌ STARTUP ERROR: CDP private key is ${keyType.toUpperCase()} — this will NOT work!`);
      console.error(`   The CDP x402 facilitator requires ECDSA P-256 (ES256) keys.`);
      console.error(`   Ed25519 keys produce JWTs that are cryptographically signed but REJECTED by CDP (causes 401).`);
      console.error(`   Fix: Regenerate your key in the CDP portal (https://portal.cdp.coinbase.com)`);
      console.error(`        and select "ECDSA" (not "Ed25519") when creating the API key.`);
      process.exit(1);
    } else if (keyType === 'rsa') {
      console.error(`❌ STARTUP ERROR: CDP private key is RSA — this will NOT work!`);
      console.error(`   The CDP x402 facilitator requires ECDSA P-256 (ES256) keys, not RSA.`);
      console.error(`   Fix: Regenerate your key in the CDP portal (https://portal.cdp.coinbase.com)`);
      console.error(`        and select "ECDSA" when creating the API key.`);
      process.exit(1);
    } else if (keyType === 'ec-explicit' || keyType === 'pkcs8') {
      console.log(`✅ CDP key type: ${keyType === 'ec-explicit' ? 'EC (explicit)' : 'PKCS#8'} — correct format for ES256.`);
    } else {
      console.warn(`⚠️  CDP key type unrecognized. Expected EC P-256 (ECDSA) PEM key.`);
      console.warn(`   If you see 401 errors, ensure your key is ECDSA P-256 (not Ed25519 or RSA).`);
    }
  }
}

export { cdpKey };

// --- JWT Auth Header Generator (mainnet only) ---
// x402 core v2 calls _createAuthHeaders() with ZERO arguments (the path is
// swallowed internally and appended by the core's own fetch). We just need
// a JWT scoped to the CDP facilitator's host+base path.
export const createAuthHeaders = async (methodOrPath, url) => {
  // x402 core v2 calls _createAuthHeaders(request) where request={method,url} (single object).
  // Our older code expected (method, url) — two string args. Handle BOTH signatures.
  if (typeof methodOrPath === 'object' && methodOrPath !== null) {
    const req = methodOrPath;
    url = req.url || req.fullUrl || req.path;
    methodOrPath = req.method || 'GET';
  }

  // Detect API version: v2 core calls with (path) only or with ZERO args
  const isV2 = typeof url === 'undefined';
  const path = isV2 ? (methodOrPath || '') : url;
  const method = isV2 ? 'GET' : methodOrPath;
  const fullUrl = isV2
    ? (path ? `${FACILITATOR_URL}/${path}` : FACILITATOR_URL)
    : path;

  if (!cdpKey) {
    throw new Error('CDP API key not loaded. Set CDP_JWT_API_KEY_NAME and CDP_JWT_API_KEY_SECRET environment variables.');
  }

  // Use the key type cached at startup — avoids redundant PEM scanning on every request.
  const keyType = _cdpKeyType;
  if (keyType === 'openssh' || keyType === 'ed25519') {
    throw new Error(
      `CDP private key is ${keyType.toUpperCase()} — Ed25519 keys cause 401 Unauthorized errors! ` +
      'The CDP x402 facilitator requires ECDSA P-256 (ES256). ' +
      'Regenerate your key in the CDP portal (https://portal.cdp.coinbase.com) and select "ECDSA".'
    );
  }
  if (keyType === 'rsa') {
    throw new Error(
      'CDP private key is RSA — the CDP x402 facilitator requires ECDSA P-256 (ES256), not RSA. ' +
      'Regenerate your key in the CDP portal and select "ECDSA".'
    );
  }
  if (keyType !== 'ec-explicit' && keyType !== 'pkcs8') {
    throw new Error(
      'CDP private key does not appear to be a valid PEM key. ' +
      'Ensure CDP_JWT_API_KEY_SECRET contains a full PEM-formatted ECDSA P-256 EC private key. ' +
      'IMPORTANT: Ed25519 keys will NOT work — they cause 401 errors. Use ECDSA P-256. ' +
      'If set in .env, newlines must be real newlines or escaped as \\\\n.'
    );
  }

  try {
    const urlObj = new URL(fullUrl);
    const jwt = await generateJwt({
      apiKeyId: cdpKey.name,
      apiKeySecret: cdpKey.privateKey,
      requestMethod: method,
      requestHost: urlObj.hostname,
      requestPath: urlObj.pathname,
      expiresIn: 120,
    });
    console.log(`🔐 JWT generated for ${method} ${urlObj.pathname} (key: ${cdpKey.name.substring(0, 30)}...)`);
    // Return headers object compatible with both v1 and v2 core APIs
    const authHeader = { Authorization: `Bearer ${jwt}` };
    return isV2 ? { headers: authHeader } : authHeader;
  } catch (error) {
    console.error('❌ JWT generation failed:', error.message);
    console.error('   Key name:', cdpKey.name);
    console.error('   Key type:', keyType);
    console.error('   Common cause: If key type is Ed25519 (not ECDSA P-256), CDP will return 401.');
    console.error('   Fix: Regenerate your API key in the CDP portal and select "ECDSA" (ES256).');
    throw error;
  }
};

// --- Facilitator: local self-facilitation (x402-4) or remote HTTP fallback ---
// X402_FACILITATOR=local + FACILITATOR_PRIVATE_KEY → this process IS the facilitator:
// verify/settle run in-process against Base via viem, removing the dead CDP dependency.
// The signer wallet pays settlement gas — keep it funded with ETH.
let facilitatorClient = null;
let x402Server;

if (process.env.X402_FACILITATOR === 'local' && process.env.FACILITATOR_PRIVATE_KEY) {
  const { x402Facilitator } = await import('@x402/core/facilitator');
  const { registerExactEvmScheme } = await import('@x402/evm/exact/facilitator');
  const { toFacilitatorEvmSigner } = await import('@x402/evm');
  const { createPublicClient, createWalletClient, http, fallback } = await import('viem');
  const { privateKeyToAccount } = await import('viem/accounts');
  const { base } = await import('viem/chains');

  const account = privateKeyToAccount(process.env.FACILITATOR_PRIVATE_KEY.trim());
  const transport = fallback((process.env.FACILITATOR_RPC_URL || 'https://mainnet.base.org,https://base-rpc.publicnode.com').split(',').map((u) => http(u.trim())));
  const publicClient = createPublicClient({ chain: base, transport });
  const walletClient = createWalletClient({ account, chain: base, transport });
  const signer = toFacilitatorEvmSigner({ ...publicClient, ...walletClient, address: account.address });
  const facilitator = registerExactEvmScheme(new x402Facilitator(), { signer, networks: NETWORK });
  // x402Facilitator structurally implements FacilitatorClient (verify/settle/getSupported);
  // the resource server awaits getSupported(), so its sync return is compatible.
  x402Server = new x402ResourceServer(facilitator).register(NETWORK, new ExactEvmScheme());
  console.log(`🏦 Local x402 facilitator active — settle signer ${account.address}, network ${NETWORK}`);
} else {
  facilitatorClient = networkConfig.requiresAuth
    ? new HTTPFacilitatorClient({ url: FACILITATOR_URL, createAuthHeaders })
    : new HTTPFacilitatorClient({ url: FACILITATOR_URL });
  x402Server = new x402ResourceServer(facilitatorClient).register(NETWORK, new ExactEvmScheme());
}

export { facilitatorClient, x402Server };
