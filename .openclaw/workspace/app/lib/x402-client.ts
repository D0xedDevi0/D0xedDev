/**
 * Browser-side x402 payment client.
 *
 * Handles:
 * - Decoding PAYMENT-REQUIRED headers from 402 responses
 * - Creating EIP-712 signed payment payloads using @x402/evm
 * - Encoding payloads for X-PAYMENT / PAYMENT-SIGNATURE headers
 * - localStorage caching of payment proofs (60-min TTL)
 */

import { ExactEvmScheme } from "@x402/evm/exact/client";
import { BrowserProvider, type Eip1193Provider } from "ethers";
import type { X402PaymentRequired } from "@/lib/x402-types";

// ── Window type augmentation ───────────────────────────────────────────────

declare global {
  interface Window {
    ethereum?: Eip1193Provider & {
      on: (event: string, handler: (...args: unknown[]) => void) => void;
      removeListener: (
        event: string,
        handler: (...args: unknown[]) => void,
      ) => void;
    };
  }
}

// ── Types ──────────────────────────────────────────────────────────────────

/** Minimal EVM signer interface required by @x402/evm */
interface ClientEvmSigner {
  readonly address: `0x${string}`;
  signTypedData(message: {
    domain: Record<string, unknown>;
    types: Record<string, unknown>;
    primaryType: string;
    message: Record<string, unknown>;
  }): Promise<`0x${string}`>;
}

// ── Base64 helpers (browser-safe) ──────────────────────────────────────────

function b64encode(str: string): string {
  const bytes = new TextEncoder().encode(str);
  const bin = Array.from(bytes, (b) => String.fromCharCode(b)).join("");
  return btoa(bin);
}

function b64decode(str: string): string {
  const bin = atob(str);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

// ── Payment header decode/encode ───────────────────────────────────────────

/**
 * Decode the base64-encoded PAYMENT-REQUIRED header value from a 402 response.
 */
export function decodePaymentRequired(
  headerValue: string,
): X402PaymentRequired {
  return JSON.parse(b64decode(headerValue)) as X402PaymentRequired;
}

/**
 * Encode a payment payload into the appropriate HTTP header(s).
 * v2 → PAYMENT-SIGNATURE header; v1 → X-PAYMENT header.
 */
function encodePaymentHeader(
  payload: Record<string, unknown>,
  version: number,
): Record<string, string> {
  const encoded = b64encode(JSON.stringify(payload));
  return version === 2
    ? { "PAYMENT-SIGNATURE": encoded }
    : { "X-PAYMENT": encoded };
}

// ── EVM signer factory ─────────────────────────────────────────────────────

/**
 * Create a ClientEvmSigner from the browser wallet (window.ethereum).
 * Returns null if no wallet is available.
 */
export async function createEvmSigner(ethersSigner?: import("ethers").JsonRpcSigner): Promise<ClientEvmSigner | null> {
  if (!ethersSigner) {
    if (typeof window === "undefined" || !window.ethereum) return null;
    const provider = new BrowserProvider(window.ethereum);
    ethersSigner = await provider.getSigner();
  }

  return {
    address: ethersSigner.address as `0x${string}`,
    signTypedData: async ({ domain, types, message }) => {
      // ethers.js v6 infers primaryType from the types structure.
      // Remove EIP712Domain if present (ethers v6 doesn't want it in the types map).
      const typesRecord = types as Record<string, unknown>;
      const { EIP712Domain: _d, ...filteredTypes } = typesRecord;
      return (await ethersSigner!.signTypedData(
        domain as Parameters<import("ethers").JsonRpcSigner["signTypedData"]>[0],
        filteredTypes as Parameters<import("ethers").JsonRpcSigner["signTypedData"]>[1],
        message,
      )) as `0x${string}`;
    },
  };
}

// ── Payment creation ───────────────────────────────────────────────────────

/**
 * Create an x402 payment payload by signing EIP-712 typed data.
 *
 * Uses @x402/evm's ExactEvmScheme which supports:
 * - EIP-3009 (transferWithAuthorization) — default for USDC
 * - Permit2 — universal ERC-20 fallback
 *
 * The user's wallet will show a "Sign Typed Data" request (no gas fee).
 * Settlement is handled server-side by the x402 facilitator.
 *
 * @param paymentRequired - Decoded payment requirements from the 402 response
 * @param signer - Browser wallet signer
 * @returns HTTP headers to include on the retry request
 */
export async function makeX402Payment(
  paymentRequired: X402PaymentRequired,
  signer: ClientEvmSigner,
): Promise<Record<string, string>> {
  // Find EVM-compatible requirements
  const requirements = paymentRequired.accepts.find((r) =>
    r.network.startsWith("eip155:"),
  );
  if (!requirements)
    throw new Error(
      "No EVM-compatible payment requirements found in 402 response.",
    );

  const scheme = new ExactEvmScheme(
    signer as ConstructorParameters<typeof ExactEvmScheme>[0],
  );
  const partialPayload = await scheme.createPaymentPayload(
    paymentRequired.x402Version,
    requirements as Parameters<typeof scheme.createPaymentPayload>[1],
  );

  // Build the complete PaymentPayload (v1 is already complete; v2 needs extra fields)
  let fullPayload: Record<string, unknown>;
  if (partialPayload.x402Version === 1) {
    fullPayload = partialPayload as unknown as Record<string, unknown>;
  } else {
    fullPayload = {
      ...partialPayload,
      resource: paymentRequired.resource,
      accepted: requirements,
      extensions: paymentRequired.extensions,
    };
  }

  return encodePaymentHeader(fullPayload, paymentRequired.x402Version);
}

// ── localStorage proof cache ───────────────────────────────────────────────

const CACHE_TTL_MS = 60 * 60 * 1000; // 60 minutes

function cacheKey(endpoint: string, wallet: string): string {
  return `x402_proof_${endpoint}_${wallet.toLowerCase()}`;
}

/**
 * Retrieve a cached payment proof for the given endpoint + wallet.
 * Returns null if not found or expired.
 */
export function getProofFromCache(
  endpoint: string,
  wallet: string,
): Record<string, string> | null {
  if (typeof window === "undefined" || typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(cacheKey(endpoint, wallet));
    if (!raw) return null;
    const { paymentHeaders, expiresAt } = JSON.parse(raw) as {
      paymentHeaders: Record<string, string>;
      expiresAt: number;
    };
    if (Date.now() > expiresAt) {
      localStorage.removeItem(cacheKey(endpoint, wallet));
      return null;
    }
    return paymentHeaders;
  } catch {
    return null;
  }
}

/**
 * Cache payment proof headers for the given endpoint + wallet (60-min TTL).
 */
export function cacheProof(
  endpoint: string,
  wallet: string,
  paymentHeaders: Record<string, string>,
): void {
  if (typeof window === "undefined" || typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(
      cacheKey(endpoint, wallet),
      JSON.stringify({ paymentHeaders, expiresAt: Date.now() + CACHE_TTL_MS }),
    );
  } catch {
    // localStorage might be full or unavailable — non-fatal
  }
}
