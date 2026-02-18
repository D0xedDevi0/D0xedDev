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
      privateKey: process.env.CDP_JWT_API_KEY_SECRET,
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
      privateKey: keyData.privateKey,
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
