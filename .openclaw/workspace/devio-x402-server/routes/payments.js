import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { checkRateLimit } from '../middleware/rate-limit.js';
import { ENDPOINT_PRICING } from '../lib/utils.js';
import { getDEVIOPrice, calculateDEVIOAmount } from '../lib/token-pricing.js';
import { verifyUSDCTransfer, verifyDEVIOTransfer } from '../lib/token-payment.js';
import { recordPaymentAndPayout } from '../lib/agent-payout.js';
import { triggerBurn } from '../lib/flywheel-client.js';
import prisma from '../lib/prisma.js';

const router = Router();
const JWT_SECRET = process.env.PAYMENT_JWT_SECRET || 'devio-x402-secret-2026';

// GET /api/pricing/:endpoint — returns current USDC and $DEVIO prices for an endpoint
router.get('/pricing/:endpoint', async (req, res) => {
  const endpoint = `/${req.params.endpoint.replace(/\*/g, '/')}`; // allow encoding paths
  
  // Try exact match or find dynamic param match
  let matchedPath = endpoint;
  let pricing = ENDPOINT_PRICING[matchedPath];
  
  if (!pricing) {
    // Try to find if there is a match like /api/agents/:id for /api/agents/123
    for (const key of Object.keys(ENDPOINT_PRICING)) {
      if (key.includes('/:')) {
         const basePattern = key.split('/:')[0];
         if (matchedPath.startsWith(basePattern + '/')) {
            matchedPath = key;
            pricing = ENDPOINT_PRICING[key];
            break;
         }
      }
    }
  }

  if (!pricing) {
    return res.status(404).json({ status: 'error', message: 'Endpoint not found in pricing table.' });
  }

  try {
    const devioPrice = await getDEVIOPrice();
    const devioAmount = pricing.usdc / devioPrice;

    res.json({
      status: 'success',
      data: {
        endpoint: matchedPath,
        description: pricing.description,
        pricing: {
          usdc: { amount: pricing.usdc, symbol: 'USDC' },
          devio: {
            amount: Math.ceil(devioAmount), // round up so users always cover the USDC equivalent
            symbol: 'DEVIO',
            price: `$${devioPrice.toFixed(6)}`,
          },
        },
      },
    });
  } catch (err) {
    console.error('GET /api/pricing error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to calculate pricing.' });
  }
});

// POST /api/pay — verify an on-chain USDC or $DEVIO transfer and issue a 60-minute access proof
router.post('/pay', async (req, res) => {
  if (!checkRateLimit(req.ip, 10, 60000)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  const { endpoint, token, txHash, fromAddress } = req.body;

  if (!endpoint || !token || !txHash || !fromAddress) {
    return res.status(400).json({ status: 'error', message: '"endpoint", "token", "txHash", and "fromAddress" are required.' });
  }
  if (token !== 'USDC' && token !== 'DEVIO') {
    return res.status(400).json({ status: 'error', message: '"token" must be "USDC" or "DEVIO".' });
  }

  const pricing = ENDPOINT_PRICING[endpoint];
  if (!pricing) {
    return res.status(400).json({ status: 'error', message: 'Unknown endpoint in pricing table.' });
  }

  const treasuryAddress = process.env.X402_PAYMENT_ADDRESS;
  if (!treasuryAddress) {
    return res.status(503).json({ status: 'error', message: 'Treasury address not configured.' });
  }

  try {
    let verified = false;

    if (token === 'USDC') {
      verified = await verifyUSDCTransfer(fromAddress, treasuryAddress, String(pricing.usdc), txHash);
    } else {
      const devioAmount = await calculateDEVIOAmount(pricing.usdc);
      verified = await verifyDEVIOTransfer(fromAddress, treasuryAddress, String(Math.ceil(devioAmount)), txHash);
    }

    if (!verified) {
      return res.status(402).json({ status: 'error', message: 'Payment verification failed. Transaction not found or amount insufficient.' });
    }

    // Deflationary flywheel: trigger $DEVIO burn for USDC payments (fire-and-forget)
    if (token === 'USDC') {
      triggerBurn(fromAddress, pricing.usdc).then((result) => {
        if (result.dryRun) {
          console.log(`[flywheel] DRY RUN burn for ${fromAddress}: ${pricing.usdc} USDC`);
        } else if (result.success) {
          console.log(`[flywheel] ✅ Burn tx: ${result.txHash}`);
        } else {
          console.warn(`[flywheel] ⚠️ Burn skipped: ${result.error}`);
        }
      }).catch(() => {}); // never propagate errors
    }

    // Agent revenue sharing: find an active agent handling this endpoint and pay 5% commission
    try {
      const endpointBase = endpoint.replace(/\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/, '/:id'); // normalise UUIDs
      const activeAgent = await prisma.agent.findFirst({
        where: { status: 'active' },
        orderBy: { created_at: 'desc' },
        select: { id: true },
      });
      if (activeAgent) {
        await recordPaymentAndPayout({
          paymentAmount: pricing.usdc,
          paymentToken: token,
          paymentHash: txHash,
          agentId: activeAgent.id,
          endpoint: endpointBase,
          payer: fromAddress,
        });
      }
    } catch (payoutErr) {
      // Payout errors must never block the payment response
      console.error('⚠️  Agent payout error (non-fatal):', payoutErr.message);
    }

    // Generate secure JWT proof (1 hour expiry)
    const proofPayload = {
      endpoint,
      wallet: fromAddress,
      token,
      txHash
    };

    const encodedProof = jwt.sign(proofPayload, JWT_SECRET, { expiresIn: '1h' });

    res.json({
      status: 'success',
      proof: encodedProof,
      expiresIn: 3600,
      message: `Payment verified! Access ${endpoint} for 60 minutes. Provide this proof in the 'x-payment-proof' header or '?proof=' query parameter.`,
    });
  } catch (err) {
    console.error('POST /api/pay error:', err.message);
    res.status(500).json({ status: 'error', message: 'Payment verification failed.' });
  }
});

export default router;
