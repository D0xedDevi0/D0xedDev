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

export const payTo = process.env.X402_PAYMENT_ADDRESS || '0x23129c0472172D75bEd1e6dd061301796760Ecd9';
export const ADMIN_WALLET = process.env.ADMIN_WALLET || '0xB39E7b3fF1Fa1E18A2235494A0115e84ECEF999e';

// --- Gracefully load CDP API key (env vars first, then JSON file) ---
let cdpKey = null;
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
}

export { cdpKey };

// --- JWT Auth Header Generator (mainnet only) ---
export const createAuthHeaders = async (method, url) => {
  if (!cdpKey) {
    throw new Error('CDP API key not loaded. Set CDP_JWT_API_KEY_NAME and CDP_JWT_API_KEY_SECRET environment variables.');
  }

  // Validate PEM key format before attempting JWT generation
  const pemOk = cdpKey.privateKey && (
    cdpKey.privateKey.includes('-----BEGIN EC PRIVATE KEY-----') ||
    cdpKey.privateKey.includes('-----BEGIN PRIVATE KEY-----')
  );
  if (!pemOk) {
    throw new Error(
      'CDP private key does not appear to be a valid PEM key. ' +
      'Ensure CDP_JWT_API_KEY_SECRET contains a full PEM-formatted EC private key. ' +
      'If set in .env, newlines must be real newlines or escaped as \\n.'
    );
  }

  try {
    const urlObj = new URL(url);
    const jwt = await generateJwt({
      apiKeyId: cdpKey.name,
      apiKeySecret: cdpKey.privateKey,
      requestMethod: method,
      requestHost: urlObj.hostname,
      requestPath: urlObj.pathname,
      expiresIn: 120,
    });
    console.log(`🔐 JWT generated for ${method} ${urlObj.pathname} (key: ${cdpKey.name.substring(0, 30)}...)`);
    return { Authorization: `Bearer ${jwt}` };
  } catch (error) {
    const pemHeader = cdpKey.privateKey.includes('-----BEGIN EC PRIVATE KEY-----')
      ? '-----BEGIN EC PRIVATE KEY-----'
      : cdpKey.privateKey.includes('-----BEGIN PRIVATE KEY-----')
        ? '-----BEGIN PRIVATE KEY-----'
        : 'unrecognized PEM header';
    console.error('❌ JWT generation failed:', error.message);
    console.error('   Key name:', cdpKey.name);
    console.error('   Key PEM header:', pemHeader);
    throw error;
  }
};

// --- Facilitator Client ---
export const facilitatorClient = networkConfig.requiresAuth
  ? new HTTPFacilitatorClient({ url: FACILITATOR_URL, createAuthHeaders })
  : new HTTPFacilitatorClient({ url: FACILITATOR_URL });

// --- Resource Server with EVM scheme ---
export const x402Server = new x402ResourceServer(facilitatorClient)
  .register(NETWORK, new ExactEvmScheme());
