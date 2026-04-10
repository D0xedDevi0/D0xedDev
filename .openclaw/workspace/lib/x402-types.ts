/**
 * TypeScript types for the x402 micro-payment protocol.
 * Supports both v1 (legacy) and v2 payment formats.
 */

/** v1 payment requirements (uses maxAmountRequired) */
export interface X402PaymentRequirementsV1 {
  scheme: string;
  network: string;
  maxAmountRequired: string;
  resource: string;
  description: string;
  mimeType: string;
  payTo: string;
  maxTimeoutSeconds: number;
  asset: string;
  extra: Record<string, unknown>;
}

/** v2 payment requirements (uses amount) */
export interface X402PaymentRequirementsV2 {
  scheme: string;
  network: string;
  amount: string;
  payTo: string;
  maxTimeoutSeconds: number;
  asset: string;
  extra: Record<string, unknown>;
}

export type X402PaymentRequirements =
  | X402PaymentRequirementsV1
  | X402PaymentRequirementsV2;

/** Helper to get the display amount regardless of version */
export function getPaymentAmount(req: X402PaymentRequirements): string {
  if ("maxAmountRequired" in req) return req.maxAmountRequired;
  return req.amount;
}

/** Decoded PAYMENT-REQUIRED header from a 402 response */
export interface X402PaymentRequired {
  x402Version: number;
  accepts: X402PaymentRequirements[];
  resource?: unknown;
  extensions?: Record<string, unknown>;
  error?: string;
}

/** Cached payment proof stored in localStorage */
export interface CachedProof {
  paymentHeaders: Record<string, string>;
  expiresAt: number;
}

/** Status of a premium section's data fetch */
export type SectionStatus = "idle" | "loading" | "loaded" | "error";

/** USDC contract addresses by chain ID */
export const USDC_ADDRESSES: Record<number, `0x${string}`> = {
  8453: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", // Base Mainnet
  84532: "0x036CbD53842c5426634e7929541eC2318f3dCF7e", // Base Sepolia
};

/** Chain names by chain ID */
export const CHAIN_NAMES: Record<number, string> = {
  8453: "Base Mainnet",
  84532: "Base Sepolia",
};

/** CAIP-2 network string to chain ID */
export const CAIP2_TO_CHAIN_ID: Record<string, number> = {
  "eip155:8453": 8453,
  "eip155:84532": 84532,
};
