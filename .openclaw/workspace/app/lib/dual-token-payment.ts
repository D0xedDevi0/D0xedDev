/**
 * Dual-Token Payment Handler for Frontend
 * Handles on-chain ERC20 transfers for both USDC and $DEVIO via the /api/pay endpoint.
 *
 * Note: USDC payments can also use the gas-free x402 EIP-712 flow (see x402-client.ts).
 * This module provides the on-chain transfer path, which is required for $DEVIO payments.
 */

import { BrowserProvider, Contract, parseUnits } from "ethers";

const ERC20_ABI = [
  "function transfer(address to, uint256 amount) public returns (bool)",
  "function decimals() view returns (uint8)",
];

const USDC_ADDRESS = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"; // Base Mainnet USDC (6 decimals)
const USDC_DECIMALS = 6;
const DEVIO_DECIMALS = 18;

export interface DualTokenPaymentOptions {
  endpoint: string;
  token: "USDC" | "DEVIO";
}

export interface DualTokenPaymentResult {
  success: true;
  txHash: string;
  proof: string;
  expiresIn: number;
}

export interface PricingData {
  endpoint: string;
  description: string;
  pricing: {
    usdc: { amount: number; symbol: string };
    devio: { amount: number; symbol: string; price: string };
  };
}

/**
 * Fetch current pricing (USDC + $DEVIO) for an endpoint.
 * @param endpoint - e.g. "api/trading/positions" (without leading slash)
 */
export async function fetchEndpointPricing(
  endpoint: string,
): Promise<PricingData> {
  const res = await fetch(`/api/pricing/${endpoint}`);
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(body.message ?? `Failed to fetch pricing for ${endpoint}`);
  }
  const body = (await res.json()) as { status: string; data: PricingData };
  return body.data;
}

/**
 * Perform an on-chain ERC20 transfer and verify it with the server.
 *
 * Flow:
 * 1. Fetch current DEVIO/USDC pricing from /api/pricing/:endpoint
 * 2. Approve the treasury to spend the tokens (standard ERC20 approve)
 * 3. Transfer tokens to the treasury address
 * 4. POST /api/pay with the tx hash to receive a base64-encoded proof
 * 5. Cache the proof in localStorage
 *
 * @param options - endpoint path and selected token
 * @returns Proof details if successful
 */
export async function initiateDualTokenPayment(
  options: DualTokenPaymentOptions,
  providedSigner?: import("ethers").JsonRpcSigner
): Promise<DualTokenPaymentResult> {
  const { endpoint, token } = options;

  let signer = providedSigner;
  if (!signer) {
    if (typeof window === "undefined" || !window.ethereum) {
      throw new Error(
        "No wallet detected. Please connect your wallet.",
      );
    }
    const provider = new BrowserProvider(window.ethereum);
    signer = await provider.getSigner();
  }

  const devioAddress = process.env.NEXT_PUBLIC_DEVIO_TOKEN_ADDRESS;
  if (token === "DEVIO" && !devioAddress) {
    throw new Error(
      "$DEVIO token address is not configured (NEXT_PUBLIC_DEVIO_TOKEN_ADDRESS).",
    );
  }

  const treasuryAddress = process.env.NEXT_PUBLIC_X402_PAYMENT_ADDRESS;
  if (!treasuryAddress) {
    throw new Error(
      "Treasury address is not configured (NEXT_PUBLIC_X402_PAYMENT_ADDRESS).",
    );
  }

  // Strip leading slash for the pricing endpoint path segment
  const pricingPath = endpoint.startsWith("/") ? endpoint.slice(1) : endpoint;

  // Fetch current pricing
  const pricing = await fetchEndpointPricing(pricingPath);
  const amount =
    token === "USDC"
      ? pricing.pricing.usdc.amount
      : pricing.pricing.devio.amount;
  const tokenAddress = token === "USDC" ? USDC_ADDRESS : devioAddress!;
  const decimals = token === "USDC" ? USDC_DECIMALS : DEVIO_DECIMALS;

  const fromAddress = await signer.getAddress();

  const tokenContract = new Contract(tokenAddress, ERC20_ABI, signer);
  const amountWei = parseUnits(String(amount), decimals);

  // Transfer tokens directly to the treasury (no approve needed for a simple p2p transfer)
  console.log(`📤 Transferring ${amount} ${token}…`);
  const transferTx = await tokenContract.transfer(treasuryAddress, amountWei);
  await transferTx.wait();

  const txHash = transferTx.hash as string;
  console.log(`✅ Transfer complete: ${txHash}`);

  // Verify with server and obtain proof
  const verifyRes = await fetch("/api/pay", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint, token, txHash, fromAddress }),
  });

  const result = (await verifyRes.json()) as {
    status: string;
    proof?: string;
    expiresIn?: number;
    message?: string;
  };

  if (!verifyRes.ok || result.status !== "success") {
    throw new Error(result.message ?? "Payment verification failed.");
  }

  console.log(`🎉 Payment verified! Proof issued.`);

  // Cache proof in localStorage for subsequent page loads
  if (typeof window !== "undefined" && typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(
        `x402_devio_proof_${endpoint}`,
        JSON.stringify({
          proof: result.proof,
          expiresAt: Date.now() + (result.expiresIn ?? 3600) * 1000,
        }),
      );
    } catch {
      // localStorage might be unavailable — non-fatal
    }
  }

  return {
    success: true,
    txHash,
    proof: result.proof!,
    expiresIn: result.expiresIn ?? 3600,
  };
}
