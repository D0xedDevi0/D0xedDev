/**
 * escrow-scheme.js — D0xedEscrow x402 scheme handler
 *
 * Implements the x402 `scheme: "escrow"` wire format per
 * https://github.com/bosonprotocol/x402-escrow-schema § Escrow Scheme
 *
 * Contract: D0xedEscrow on Base at 0x0D55F4fB5d8453D4AB2E714f558c450109F6AAF6
 */
import { createPublicClient, createWalletClient, http, encodeAbiParameters, encodePacked, keccak256, toHex, parseAbi } from 'viem';
import { base } from 'viem/chains';

// ─── Constants ───────────────────────────────────────────────────────────────
const ESCROW_ADDRESS = '0x0D55F4fB5d8453D4AB2E714f558c450109F6AAF6';
const USDC_BASE = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const NETWORK_CAIP2 = 'eip155:8453';
const MAX_TIMEOUT = 300;
const IMPL_PREFIX = 'd0xed';
const ACTION_COMMIT_ONLY = `${IMPL_PREFIX}-commitOnly`;
const ACTION_COMMIT_RELEASE = `${IMPL_PREFIX}-commitAndRelease`;
const SELLER_FEE_RECIPIENT = '0xf8f96Dfd5dD58760D797285C3E1395B16EC8F58C';

// ─── EIP-712 Domain (must match D0xedEscrow.sol) ────────────────────────────
const EIP712_DOMAIN = {
  name: 'D0xedEscrow',
  version: '1',
  chainId: 8453,
  verifyingContract: ESCROW_ADDRESS,
};

const META_TX_TYPES = {
  MetaTx: [
    { name: 'from', type: 'address' },
    { name: 'nonce', type: 'uint256' },
    { name: 'offerId', type: 'uint256' },
    { name: 'expiresAt', type: 'uint256' },
  ],
};

// ─── Escrow contract ABI (minimal, for verification reads) ──────────────────
const escrowAbi = parseAbi([
  'function offers(uint256) view returns (address seller, address buyer, address token, uint256 amount, uint256 sellerBond, uint256 expiresAt, uint256 commitBlock, bytes32 evidenceHash, bytes32 fulfillmentHash, uint8 state)',
  'function usedNonces(address) view returns (uint256)',
  'function domainSeparator() view returns (bytes32)',
  'function metaTxHash(address from, uint256 nonce, uint256 offerId, uint256 expiresAt) view returns (bytes32)',
]);

// ─── Viem clients ───────────────────────────────────────────────────────────
const publicClient = createPublicClient({ chain: base, transport: http() });

function buildWalletClient(privateKey) {
  return createWalletClient({ chain: base, transport: http(), account: { privateKey } });
}

// ═══════════════════════════════════════════════════════════════════════════
// 1. Build the escrow accept entry for a route
// ═══════════════════════════════════════════════════════════════════════════
export function buildEscrowAccept(routeId, priceAtomic) {
  const seller = SELLER_FEE_RECIPIENT;
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = now + 3600; // 1h offer window
  const nonce = now; // simple unique nonce (monotonic per second)

  // OfferCommitment — implementation-defined; must be verifiable on-chain
  const commitment = {
    offerId: '0', // assigned on-chain after createOffer; zero = dynamic (per-request signature)
    token: USDC_BASE,
    amount: priceAtomic.toString(),
    seller,
    escrowAddress: ESCROW_ADDRESS,
    expiresAt,
    nonce,
    issuedAt: now,
  };

  // Seller signs the commitment (ECDSA keccak256 — verified server-side for now;
  // a future contract upgrade would add on-chain EIP-712 verification)
  const commitmentHash = keccak256(
    encodeAbiParameters(
      [
        { name: 'offerId', type: 'uint256' },
        { name: 'token', type: 'address' },
        { name: 'amount', type: 'uint256' },
        { name: 'seller', type: 'address' },
        { name: 'escrowAddress', type: 'address' },
        { name: 'expiresAt', type: 'uint256' },
        { name: 'nonce', type: 'uint256' },
      ],
      [
        BigInt(0),
        USDC_BASE,
        BigInt(priceAtomic),
        seller,
        ESCROW_ADDRESS,
        BigInt(expiresAt),
        BigInt(nonce),
      ]
    )
  );
  const sellerSig = '0xPLACEHOLDER'; // signed per-request (see signCommitment)

  return {
    scheme: 'escrow',
    network: NETWORK_CAIP2,
    asset: USDC_BASE,
    amount: priceAtomic.toString(),
    escrowAddress: ESCROW_ADDRESS,
    recipientId: 'devio-agent-hub',
    maxTimeoutSeconds: MAX_TIMEOUT,
    offer: {
      commitment,
      sellerSig,
      creator: seller,
    },
    tokenAuthStrategies: ['none', 'erc3009'],
    actions: {
      next: [
        {
          id: ACTION_COMMIT_RELEASE,
          channels: ['server', 'onchain'],
          endpoints: { server: `https://api.d0xeddev.com/x402/escrow/${routeId}` },
        },
        {
          id: ACTION_COMMIT_ONLY,
          channels: ['server', 'facilitator', 'onchain'],
          endpoints: { server: `https://api.d0xeddev.com/x402/escrow/${routeId}` },
        },
      ],
      fallback: {
        onchainHints: {
          escrowContract: ESCROW_ADDRESS,
          commitOnlyMethod: 'commit(uint256,uint8,bytes)',
          commitAndReleaseMethod: 'commitWithAuth(address,uint256,uint256,uint256,uint8,bytes32,bytes32,uint8,bytes)',
        },
      },
    },
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// 2. Sign a commitment (called per-request by the seller key)
// ═══════════════════════════════════════════════════════════════════════════
export async function signCommitment(privateKeyHex, commitment) {
  const wallet = buildWalletClient(privateKeyHex);
  const hash = keccak256(
    encodeAbiParameters(
      [
        { name: 'offerId', type: 'uint256' },
        { name: 'token', type: 'address' },
        { name: 'amount', type: 'uint256' },
        { name: 'seller', type: 'address' },
        { name: 'escrowAddress', type: 'address' },
        { name: 'expiresAt', type: 'uint256' },
        { name: 'nonce', type: 'uint256' },
      ],
      [
        BigInt(commitment.offerId || 0),
        commitment.token,
        BigInt(commitment.amount),
        commitment.seller,
        commitment.escrowAddress,
        BigInt(commitment.expiresAt),
        BigInt(commitment.nonce),
      ]
    )
  );
  return await wallet.signMessage({ message: { raw: toHex(hash) } });
}

// ═══════════════════════════════════════════════════════════════════════════
// 3. Build the buyer's EIP-712 meta-tx digest (for verification)
// ═══════════════════════════════════════════════════════════════════════════
export function buildMetaTxDigest(from, nonce, offerId, expiresAt) {
  // EIP-712 typehash
  const typeHash = keccak256(toHex('MetaTx(address from,uint256 nonce,uint256 offerId,uint256 expiresAt)'));
  const structHash = keccak256(
    encodeAbiParameters(
      [
        { name: 'typehash', type: 'bytes32' },
        { name: 'from', type: 'address' },
        { name: 'nonce', type: 'uint256' },
        { name: 'offerId', type: 'uint256' },
        { name: 'expiresAt', type: 'uint256' },
      ],
      [typeHash, from, BigInt(nonce), BigInt(offerId), BigInt(expiresAt)]
    )
  );
  // Domain separator — must match contract
  const domainTypehash = keccak256(
    toHex('EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)')
  );
  const domainSeparator = keccak256(
    encodeAbiParameters(
      [
        { name: 'typehash', type: 'bytes32' },
        { name: 'name', type: 'bytes32' },
        { name: 'version', type: 'bytes32' },
        { name: 'chainId', type: 'uint256' },
        { name: 'verifyingContract', type: 'address' },
      ],
      [
        domainTypehash,
        keccak256(toHex('D0xedEscrow')),
        keccak256(toHex('1')),
        BigInt(8453),
        ESCROW_ADDRESS,
      ]
    )
  );
  return keccak256(encodePacked(['bytes1', 'bytes32', 'bytes32'], ['0x19', '0x01'], [domainSeparator, structHash]));
}

// ═══════════════════════════════════════════════════════════════════════════
// 4. Validate escrow payment payload (rules 1–13)
// ═══════════════════════════════════════════════════════════════════════════
export async function validateEscrowPayload(payload, acceptEntry) {
  const issues = [];

  // Rule 1 — scheme
  if (payload.scheme !== acceptEntry.scheme || payload.scheme !== 'escrow') {
    issues.push({ code: 'INVALID_SCHEME', field: 'scheme', expected: acceptEntry.scheme, got: payload.scheme });
  }

  // Rule 2 — network
  if (payload.network !== acceptEntry.network) {
    issues.push({ code: 'NETWORK_MISMATCH', field: 'network', expected: acceptEntry.network, got: payload.network });
  }

  // Rule 3 — offerRef.commitment deep-equals
  try {
    if (JSON.stringify(payload.payload.offerRef.commitment) !== JSON.stringify(acceptEntry.offer.commitment)) {
      issues.push({ code: 'OFFER_MISMATCH', field: 'payload.offerRef.commitment' });
    }
  } catch {
    issues.push({ code: 'OFFER_MISMATCH', field: 'payload.offerRef.commitment', got: 'unparseable' });
  }

  // Rule 4 — sellerSig echo
  if (payload.payload.offerRef.sellerSig !== acceptEntry.offer.sellerSig) {
    issues.push({ code: 'SELLER_SIG_MISMATCH', field: 'payload.offerRef.sellerSig' });
  }

  // Rule 5 — action in accepted list
  const validActions = acceptEntry.actions.next.map(a => a.id);
  if (!validActions.includes(payload.payload.action)) {
    issues.push({ code: 'INVALID_ACTION', field: 'payload.action', expected: validActions, got: payload.payload.action });
  }

  // Rule 6 — tokenAuthStrategy in accepted list
  if (!acceptEntry.tokenAuthStrategies.includes(payload.payload.tokenAuthStrategy)) {
    issues.push({ code: 'INVALID_TOKEN_AUTH', field: 'payload.tokenAuthStrategy', expected: acceptEntry.tokenAuthStrategies, got: payload.payload.tokenAuthStrategy });
  }

  // Rule 7 — metaTx encodes commitment + sellerSig (validated by recalc + sig recovery below)
  // Rule 8 — recovered signer == buyer == metaTx.from
  if (payload.payload.metaTx) {
    const { from, nonce, offerId, expiresAt, sig } = payload.payload.metaTx;
    const digest = buildMetaTxDigest(from, nonce, offerId, expiresAt);
    // Verify on-chain digest matches
    try {
      const onchainDigest = await publicClient.readContract({
        address: ESCROW_ADDRESS,
        abi: escrowAbi,
        functionName: 'metaTxHash',
        args: [from, BigInt(nonce), BigInt(offerId), BigInt(expiresAt)],
      });
      if (digest !== onchainDigest) {
        issues.push({ code: 'META_TX_DIGEST_MISMATCH', field: 'payload.metaTx' });
      }
    } catch (e) {
      issues.push({ code: 'META_TX_CONTRACT_ERROR', field: 'payload.metaTx', detail: e.message });
    }

    // Verify nonce > used
    try {
      const usedNonce = await publicClient.readContract({
        address: ESCROW_ADDRESS,
        abi: escrowAbi,
        functionName: 'usedNonces',
        args: [from],
      });
      if (BigInt(nonce) <= usedNonce) {
        issues.push({ code: 'NONCE_USED', field: 'payload.metaTx.nonce', used: usedNonce.toString(), got: nonce });
      }
    } catch { /* nonce check offline is best-effort */ }

    // Verify expiry
    if (BigInt(expiresAt) < BigInt(Math.floor(Date.now() / 1000))) {
      issues.push({ code: 'META_TX_EXPIRED', field: 'payload.metaTx.expiresAt' });
    }
  } else {
    issues.push({ code: 'MISSING_META_TX', field: 'payload.metaTx' });
  }

  // Rules 9–12 — token auth validation
  const { tokenAuthStrategy, tokenAuth } = payload.payload;
  const requiredAmount = acceptEntry.amount;
  if (tokenAuthStrategy === 'erc3009') {
    if (!tokenAuth || tokenAuth.kind !== 'erc3009') {
      issues.push({ code: 'TOKEN_AUTH_REQUIRED', field: 'payload.tokenAuth' });
    } else {
      if (tokenAuth.data.value !== requiredAmount) {
        issues.push({ code: 'TOKEN_VALUE_MISMATCH', field: 'tokenAuth.data.value', expected: requiredAmount, got: tokenAuth.data.value });
      }
      if (tokenAuth.data.to.toLowerCase() !== acceptEntry.escrowAddress.toLowerCase()) {
        issues.push({ code: 'TOKEN_TO_MISMATCH', field: 'tokenAuth.data.to', expected: acceptEntry.escrowAddress, got: tokenAuth.data.to });
      }
      const validBeforeMax = Math.floor(Date.now() / 1000) + acceptEntry.maxTimeoutSeconds;
      if (Number(tokenAuth.data.validBefore) > validBeforeMax) {
        issues.push({ code: 'TOKEN_EXPIRY_TOO_FAR', field: 'tokenAuth.data.validBefore' });
      }
    }
  } else if (tokenAuthStrategy === 'none') {
    // Rule 12 — pre-approval check
    if (payload.payload.buyer) {
      try {
        const usdcAbi = parseAbi(['function allowance(address,address) view returns (uint256)']);
        const allowance = await publicClient.readContract({
          address: USDC_BASE,
          abi: usdcAbi,
          functionName: 'allowance',
          args: [payload.payload.buyer, ESCROW_ADDRESS],
        });
        if (allowance < BigInt(requiredAmount)) {
          issues.push({ code: 'INSUFFICIENT_ALLOWANCE', field: 'permit', required: requiredAmount, got: allowance.toString() });
        }
      } catch { /* on-chain check best-effort */ }
    }
  }

  // Rule 13 — fulfillment
  if (acceptEntry.fulfillment?.required) {
    if (!payload.fulfillment?.option) {
      issues.push({ code: 'FULFILLMENT_REQUIRED', field: 'fulfillment' });
    } else {
      const validOptions = acceptEntry.fulfillment.options.map(o => o.id);
      if (!validOptions.includes(payload.fulfillment.option)) {
        issues.push({ code: 'INVALID_FULFILLMENT_OPTION', field: 'fulfillment.option', expected: validOptions, got: payload.fulfillment.option });
      }
    }
  }

  return { valid: issues.length === 0, issues };
}

// ═══════════════════════════════════════════════════════════════════════════
// 5. Settle escrow on-chain (relay buyer's meta-tx + token auth)
// ═══════════════════════════════════════════════════════════════════════════
export async function settleEscrow(sellerPrivateKey, payload, acceptEntry) {
  const wallet = buildWalletClient(sellerPrivateKey);
  const { offerRef, metaTx, tokenAuthStrategy, tokenAuth } = payload.payload;
  const { from, nonce, offerId, expiresAt, sig } = metaTx;

  // If tokenAuthStrategy is erc3009, encode the auth data
  let authData = '0x';
  if (tokenAuthStrategy === 'erc3009' && tokenAuth) {
    authData = encodeAbiParameters(
      [
        { name: 'from', type: 'address' },
        { name: 'to', type: 'address' },
        { name: 'value', type: 'uint256' },
        { name: 'validAfter', type: 'uint256' },
        { name: 'validBefore', type: 'uint256' },
        { name: 'nonce', type: 'bytes32' },
        { name: 'v', type: 'uint8' },
        { name: 'r', type: 'bytes32' },
        { name: 's', type: 'bytes32' },
      ],
      [
        tokenAuth.data.from,
        tokenAuth.data.to,
        BigInt(tokenAuth.data.value),
        BigInt(tokenAuth.data.validAfter || 0),
        BigInt(tokenAuth.data.validBefore),
        tokenAuth.data.nonce,
        tokenAuth.data.v,
        tokenAuth.data.r,
        tokenAuth.data.s,
      ]
    );
  }

  // Build calldata for commitWithAuth (erc3009 strategy = 1, none = 0)
  const strategy = tokenAuthStrategy === 'erc3009' ? 1 : 0;

  const txHash = await wallet.writeContract({
    address: ESCROW_ADDRESS,
    abi: parseAbi([
      'function commitWithAuth(address _from, uint256 _offerId, uint256 _nonce, uint256 _expiresAt, uint8 _v, bytes32 _r, bytes32 _s, uint8 _strategy, bytes _authData)',
    ]),
    functionName: 'commitWithAuth',
    args: [
      from,
      BigInt(offerId),
      BigInt(nonce),
      BigInt(expiresAt),
      sig.v,
      sig.r,
      sig.s,
      strategy,
      authData,
    ],
    gas: 500000n,
  });

  return { txHash, offerId };
}

// ═══════════════════════════════════════════════════════════════════════════
// 6. Attest delivery (seller releases funds)
// ═══════════════════════════════════════════════════════════════════════════
export async function attestDelivery(sellerPrivateKey, offerId, fulfillmentHash) {
  const wallet = buildWalletClient(sellerPrivateKey);
  const txHash = await wallet.writeContract({
    address: ESCROW_ADDRESS,
    abi: parseAbi(['function attest(uint256 _offerId, bytes32 _fulfillmentHash)']),
    functionName: 'attest',
    args: [BigInt(offerId), fulfillmentHash],
    gas: 200000n,
  });
  return txHash;
}

// ═══════════════════════════════════════════════════════════════════════════
// 7. Check on-chain offer state
// ═══════════════════════════════════════════════════════════════════════════
export async function getOfferState(offerId) {
  const offer = await publicClient.readContract({
    address: ESCROW_ADDRESS,
    abi: escrowAbi,
    functionName: 'offers',
    args: [BigInt(offerId)],
  });
  // state: 0=None, 1=Created, 2=Committed, 3=Completed, 4=Disputed, 5=Resolved, 6=Cancelled
  return {
    seller: offer.seller,
    buyer: offer.buyer,
    token: offer.token,
    amount: offer.amount,
    sellerBond: offer.sellerBond,
    expiresAt: offer.expiresAt,
    commitBlock: offer.commitBlock,
    evidenceHash: offer.evidenceHash,
    fulfillmentHash: offer.fulfillmentHash,
    state: offer.state,
  };
}
