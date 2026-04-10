/**
 * cdp-auth - Core Authentication Utilities
 * Reusable functions for CDP API authentication
 */

import { generateJwt } from "@coinbase/cdp-sdk/auth";
import { readFileSync } from 'fs';
import { resolve } from 'path';
import * as dotenv from 'dotenv';

dotenv.config();

/**
 * CDP API Key Data
 */
export interface CdpKeyData {
  name: string;
  privateKey: string;
}

/**
 * JWT Generation Options
 */
export interface JwtOptions {
  requestMethod: string;
  requestHost: string;
  requestPath: string;
  expiresIn?: number;
}

/** Detected PEM key algorithm type */
export type CdpKeyAlgorithm = 'ec-explicit' | 'pkcs8' | 'openssh' | 'ed25519' | 'rsa' | 'unknown';

/**
 * Validate that a CDP API key is the correct algorithm (ECDSA P-256 / ES256).
 * The CDP x402 facilitator requires ECDSA P-256 keys. Ed25519 keys produce
 * JWTs that are cryptographically signed but rejected by CDP with 401 errors.
 *
 * @param privateKey - PEM-formatted private key string
 * @returns Validation result with detected algorithm and error message if invalid
 */
export function validateCdpKeyType(privateKey: string): { valid: boolean; algorithm: CdpKeyAlgorithm; error?: string } {
  let algorithm: CdpKeyAlgorithm = 'unknown';
  if (!privateKey) {
    return { valid: false, algorithm, error: 'Private key is empty.' };
  }
  if (privateKey.includes('-----BEGIN EC PRIVATE KEY-----')) algorithm = 'ec-explicit';
  else if (privateKey.includes('-----BEGIN PRIVATE KEY-----')) algorithm = 'pkcs8';
  else if (privateKey.includes('-----BEGIN OPENSSH PRIVATE KEY-----')) algorithm = 'openssh';
  else if (privateKey.includes('-----BEGIN ED25519 PRIVATE KEY-----')) algorithm = 'ed25519';
  else if (privateKey.includes('-----BEGIN RSA PRIVATE KEY-----')) algorithm = 'rsa';

  if (algorithm === 'openssh' || algorithm === 'ed25519') {
    return {
      valid: false,
      algorithm,
      error:
        `CDP private key is ${algorithm.toUpperCase()} — WRONG KEY TYPE! ` +
        'The CDP x402 facilitator requires ECDSA P-256 (ES256). ' +
        'Ed25519 keys produce JWTs that are cryptographically signed but REJECTED by CDP (causes 401). ' +
        'Fix: Regenerate your key at https://portal.cdp.coinbase.com and select "ECDSA" (not "Ed25519").',
    };
  }
  if (algorithm === 'rsa') {
    return {
      valid: false,
      algorithm,
      error:
        'CDP private key is RSA — WRONG KEY TYPE! ' +
        'The CDP x402 facilitator requires ECDSA P-256 (ES256), not RSA. ' +
        'Fix: Regenerate your key at https://portal.cdp.coinbase.com and select "ECDSA".',
    };
  }
  if (algorithm === 'ec-explicit' || algorithm === 'pkcs8') {
    return { valid: true, algorithm };
  }
  return {
    valid: false,
    algorithm,
    error:
      'CDP private key has an unrecognized format. Expected ECDSA P-256 PEM key ' +
      '(-----BEGIN EC PRIVATE KEY----- or -----BEGIN PRIVATE KEY-----). ' +
      'IMPORTANT: Ed25519 keys will NOT work — they cause 401 errors. Use ECDSA P-256.',
  };
}

/**
 * Normalize a PEM private key by replacing literal \n escape sequences with
 * actual newline characters. This is a common issue when setting environment
 * variables in .env files or CI secrets where newlines are escaped.
 * Always applies the replacement to handle mixed or partially-escaped keys.
 */
function normalizePemKey(key: string): string {
  // Always replace literal \n (backslash + n) with actual newlines.
  // This is safe even if the key already contains real newlines, because
  // a properly formatted PEM key will never contain a literal backslash-n sequence.
  return key.replace(/\\n/g, '\n');
}

/**
 * Load CDP API Key from JSON file or environment variables
 * Priority: Environment variables > CDP_API_KEY.json
 * 
 * @returns CDP API key data
 * @throws Error if key cannot be loaded
 */
export async function loadCdpKey(): Promise<CdpKeyData> {
  console.log("Attempting to load CDP API Key...");
  // Check environment variables first (use specific JWT-related var names to avoid conflicts)
  if (process.env.CDP_JWT_API_KEY_NAME && process.env.CDP_JWT_API_KEY_SECRET) {
    console.log("CDP API Key found in environment variables.");
    console.log("CDP_JWT_API_KEY_NAME: " + process.env.CDP_JWT_API_KEY_NAME);
    // DO NOT LOG CDP_JWT_API_KEY_SECRET - it's sensitive!
    return {
      name: process.env.CDP_JWT_API_KEY_NAME,
      // Normalize PEM key: env vars often have literal \n instead of real newlines
      privateKey: normalizePemKey(process.env.CDP_JWT_API_KEY_SECRET),
    };
  }

  console.log("CDP API Key not found in environment variables. Falling back to CDP_API_KEY.json...");
  try {
    // Use simple relative path (matches working generate-jwt.ts)
    const keyData = JSON.parse(readFileSync('CDP_API_KEY.json', 'utf-8'));
    
    if (!keyData.name || !keyData.privateKey) {
      throw new Error('Invalid CDP_API_KEY.json format: missing name or privateKey');
    }
    
    return {
      name: keyData.name,
      // Normalize PEM key from JSON (may also have escaped newlines)
      privateKey: normalizePemKey(keyData.privateKey),
    };
  } catch (error: any) {
    throw new Error(
      `Failed to load CDP API key for JWT generation. Ensure CDP_API_KEY.json exists in the current directory or set CDP_JWT_API_KEY_NAME and CDP_JWT_API_KEY_SECRET environment variables. Error: ${error.message}`
    );
  }
}

/**
 * Generate a CDP JWT token for API authentication
 * Uses ECDSA ES256 signing with the CDP API key
 * 
 * @param options - JWT generation options
 * @returns JWT token string
 * @throws Error if JWT generation fails
 */
export async function generateCdpJwt(options: JwtOptions): Promise<string> {
  const { requestMethod, requestHost, requestPath, expiresIn = 120 } = options;

  console.log("Generating CDP JWT...");
  console.log(`  Method: ${requestMethod}`);
  console.log(`  Host: ${requestHost}`);
  console.log(`  Path: ${requestPath}`);

  // Load CDP API key
  const keyData = await loadCdpKey();

  // Validate key format and algorithm before attempting generation
  const keyNameOk = keyData.name && keyData.name.length > 0;
  if (!keyNameOk) {
    throw new Error('CDP API key name is empty. Check CDP_JWT_API_KEY_NAME.');
  }
  const keyTypeCheck = validateCdpKeyType(keyData.privateKey);
  if (!keyTypeCheck.valid) {
    throw new Error(keyTypeCheck.error || 'CDP API key type validation failed.');
  }

  try {
    const token = await generateJwt({
      apiKeyId: keyData.name,
      apiKeySecret: keyData.privateKey,
      requestMethod,
      requestHost,
      requestPath,
      expiresIn,
    });

    console.log("CDP JWT generated successfully.");
    // DO NOT LOG THE JWT TOKEN - IT'S SENSITIVE!
    return token;
  } catch (error: any) {
    console.error("ERROR: JWT generation failed!");
    throw new Error(`Failed to generate CDP JWT: ${error.message}`);
  }
}

/**
 * Create Authorization headers with CDP JWT
 * Convenience function for HTTP requests
 * 
 * @param method - HTTP method
 * @param url - Full URL (scheme + host + path)
 * @returns Authorization header object
 */
export async function createCdpAuthHeaders(
  method: string,
  url: string
): Promise<{ Authorization: string }> {
  const urlObj = new URL(url);
  const jwt = await generateCdpJwt({
    requestMethod: method,
    requestHost: urlObj.hostname,
    requestPath: urlObj.pathname,
    expiresIn: 120,
  });

  return { Authorization: `Bearer ${jwt}` };
}
