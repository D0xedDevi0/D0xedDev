/**
 * skills/security-framework/scripts/wallet-verifier.ts
 *
 * Centralised Ethereum wallet signature verification using ethers v6.
 * Used to authenticate agent operators and verify on-chain identities.
 */

import { ethers } from 'ethers';

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * Minimal interface for the Prisma client subset used by this module.
 * Avoids taking a hard dependency on @prisma/client while preserving type safety.
 */
export interface AgentPrismaClient {
  agent: {
    findUnique(args: { where: { id: string } }): Promise<{ wallet: string } | null>;
  };
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Verify that `signature` was produced by signing `message` with the private key
 * corresponding to `expectedAddress`.
 *
 * @param message           The plaintext message that was signed.
 * @param signature         Hex-encoded ECDSA signature (0x-prefixed).
 * @param expectedAddress   The Ethereum address we expect to have signed the message.
 * @returns `true` if the recovered address matches `expectedAddress` (case-insensitive).
 */
export function verifyWalletSignature(
  message: string,
  signature: string,
  expectedAddress: string,
): boolean {
  try {
    const recovered = ethers.verifyMessage(message, signature);
    return recovered.toLowerCase() === expectedAddress.toLowerCase();
  } catch {
    return false;
  }
}

/**
 * Sign `message` with the supplied private key and return both the signature
 * and the derived Ethereum address.
 *
 * @param message     The plaintext message to sign.
 * @param privateKey  Hex-encoded private key (0x-prefixed or bare).
 * @returns `{ signature, address }` where `address` is the checksummed sender address.
 */
export async function createSignedMessage(
  message: string,
  privateKey: string,
): Promise<{ signature: string; address: string }> {
  const wallet = new ethers.Wallet(privateKey);
  const signature = await wallet.signMessage(message);
  return { signature, address: wallet.address };
}

/**
 * Look up the registered wallet for `agentId` in the database and verify
 * that `signature` was produced by the owner of that wallet.
 *
 * The signature should be over a canonical message agreed upon by both
 * the client and server (e.g. `devio:agent:verify:<agentId>:<timestampSec>`).
 * This function recovers the signer from `agentId` as the signed message;
 * callers are responsible for constructing and passing the same message that
 * was signed on the client side.
 *
 * @param agentId       UUID of the agent record.
 * @param signature     Hex-encoded ECDSA signature supplied by the caller.
 * @param prismaClient  An initialised Prisma client instance.
 * @returns `true` when the signature is valid for the agent's registered wallet.
 */
export async function verifyAgentIdentity(
  agentId: string,
  signature: string,
  prismaClient: AgentPrismaClient,
): Promise<boolean> {
  try {
    const agent = await prismaClient.agent.findUnique({ where: { id: agentId } });
    if (!agent?.wallet) return false;

    // Accept any message that includes the agentId — callers should pass the
    // same message that was signed on the client side.
    const recovered = ethers.verifyMessage(agentId, signature);
    return recovered.toLowerCase() === agent.wallet.toLowerCase();
  } catch {
    return false;
  }
}
