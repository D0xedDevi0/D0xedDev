import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { checkRateLimit } from '../middleware/rate-limit.js';

const router = Router();

const REQUIRED_FIELDS = [
  'projectName',
  'chain',
  'website',
  'teamContact',
  'requestType',
  'budgetOrAllocation',
  'whyFit',
];

const SUSPICIOUS_KEYWORDS = [
  'guaranteed returns',
  'connect wallet',
  'seed phrase',
  'double your',
  'airdrop now',
  'instant profit',
  'send funds first',
  'claim now',
  'private key',
];

const SPONSORSHIP_REVIEW_STATES = ['submitted', 'screening', 'approved', 'rejected'];

function normalizeReviewState(value) {
  return SPONSORSHIP_REVIEW_STATES.includes(value) ? value : 'submitted';
}

function isLikelyUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function isLikelyEthAddress(value) {
  return /^0x[a-fA-F0-9]{40}$/.test(value);
}

function validateSponsorshipPayload(body) {
  for (const field of REQUIRED_FIELDS) {
    const value = body[field];
    if (typeof value !== 'string' || value.trim().length === 0) {
      return { ok: false, message: `Missing required field: ${field}` };
    }
  }

  if (body.disclaimerAccepted !== true) {
    return {
      ok: false,
      message: 'You must acknowledge that review is not endorsement.',
    };
  }

  if (!isLikelyUrl(body.website)) {
    return { ok: false, message: 'Website must be a valid http/https URL.' };
  }

  if (body.twitter && !isLikelyUrl(body.twitter)) {
    return { ok: false, message: 'Twitter/X link must be a valid URL.' };
  }

  if (body.telegramOrDiscord && !isLikelyUrl(body.telegramOrDiscord)) {
    return { ok: false, message: 'Telegram/Discord link must be a valid URL.' };
  }

  if (body.tokenAddress && !isLikelyEthAddress(body.tokenAddress)) {
    return { ok: false, message: 'Token address must be a valid EVM address.' };
  }

  return {
    ok: true,
    value: {
      projectName: body.projectName.trim(),
      tokenAddress: body.tokenAddress?.trim() || null,
      chain: body.chain.trim(),
      website: body.website.trim(),
      twitter: body.twitter?.trim() || null,
      telegramOrDiscord: body.telegramOrDiscord?.trim() || null,
      teamContact: body.teamContact.trim(),
      requestType: body.requestType.trim(),
      budgetOrAllocation: body.budgetOrAllocation.trim(),
      lpDetails: body.lpDetails?.trim() || null,
      whyFit: body.whyFit.trim(),
      disclaimerAccepted: true,
    },
  };
}

function screenSponsorshipPayload(body) {
  const haystack = [
    body.projectName,
    body.website,
    body.twitter ?? '',
    body.telegramOrDiscord ?? '',
    body.teamContact,
    body.requestType,
    body.budgetOrAllocation,
    body.lpDetails ?? '',
    body.whyFit,
  ]
    .join('\n')
    .toLowerCase();

  const flags = [];

  for (const keyword of SUSPICIOUS_KEYWORDS) {
    if (haystack.includes(keyword)) {
      flags.push(`Suspicious phrase detected: "${keyword}"`);
    }
  }

  if (!body.tokenAddress) {
    flags.push('No token contract supplied for review.');
  }

  if (!body.lpDetails || body.lpDetails.trim().length < 8) {
    flags.push('LP / liquidity details are sparse.');
  }

  const riskLevel = flags.length >= 4 ? 'high' : flags.length >= 2 ? 'medium' : 'low';
  const reviewState =
    riskLevel === 'high' ? 'rejected' : riskLevel === 'medium' ? 'submitted' : 'screening';

  const summary =
    flags.length === 0
      ? 'No obvious red flags detected. Submission can proceed to manual screening. Review is not endorsement.'
      : `Screening flagged ${flags.length} item(s): ${flags.join('; ')}. Review is not endorsement.`;

  return {
    riskLevel,
    flags,
    summary,
    recommendedStatus: reviewState,
    reviewState,
  };
}

function extractClientIp(req) {
  const xForwardedFor = req.headers['x-forwarded-for'];
  if (typeof xForwardedFor === 'string' && xForwardedFor.length > 0) {
    return xForwardedFor.split(',')[0].trim();
  }

  const xRealIp = req.headers['x-real-ip'];
  if (typeof xRealIp === 'string' && xRealIp.length > 0) {
    return xRealIp.trim();
  }

  return req.ip || 'unknown';
}

function setRateLimitHeaders(res, maxRequests, windowMs) {
  const resetAtSeconds = Math.ceil((Date.now() + windowMs) / 1000);
  res.setHeader('X-RateLimit-Limit', String(maxRequests));
  if (!res.getHeader('X-RateLimit-Remaining')) {
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, maxRequests - 1)));
  }
  if (!res.getHeader('X-RateLimit-Reset')) {
    res.setHeader('X-RateLimit-Reset', String(resetAtSeconds));
  }
}

// GET /api/sponsorships — list submissions
router.get('/sponsorships', async (_req, res) => {
  try {
    const submissions = await prisma.sponsorshipSubmission.findMany({
      orderBy: { submitted_at: 'desc' },
      select: {
        id: true,
        project_name: true,
        token_address: true,
        chain: true,
        website: true,
        twitter: true,
        telegram_or_discord: true,
        team_contact: true,
        request_type: true,
        budget_or_allocation: true,
        lp_details: true,
        why_fit: true,
        disclaimer_accepted: true,
        screening_risk_level: true,
        screening_flags: true,
        screening_summary: true,
        screening_recommended_status: true,
        status: true,
        submitted_at: true,
      },
    });

    const data = submissions.map((s) => {
      const reviewState = normalizeReviewState(s.status);
      return {
      id: s.id,
      projectName: s.project_name,
      tokenAddress: s.token_address ?? undefined,
      chain: s.chain,
      website: s.website,
      twitter: s.twitter ?? undefined,
      telegramOrDiscord: s.telegram_or_discord ?? undefined,
      teamContact: s.team_contact,
      requestType: s.request_type,
      budgetOrAllocation: s.budget_or_allocation,
      lpDetails: s.lp_details ?? undefined,
      whyFit: s.why_fit,
      disclaimerAccepted: s.disclaimer_accepted,
      status: reviewState,
      reviewState,
      submittedAt: s.submitted_at,
      screening: {
        riskLevel: s.screening_risk_level,
        flags: Array.isArray(s.screening_flags) ? s.screening_flags : [],
        summary: s.screening_summary,
        recommendedStatus: s.screening_recommended_status,
      },
    };
    });

    return res.json({ status: 'success', data, total: data.length });
  } catch (error) {
    console.error('GET /api/sponsorships error:', error?.message || error);
    return res
      .status(500)
      .json({ status: 'error', message: 'Failed to fetch sponsorship submissions.' });
  }
});

// POST /api/sponsorships — validate, screen, persist with per-IP rate limit
router.post('/sponsorships', async (req, res) => {
  const clientIp = extractClientIp(req);

  // 5 submissions per 10 minutes per source
  const rateAllowed = checkRateLimit(clientIp, 5, 10 * 60 * 1000, res);
  setRateLimitHeaders(res, 5, 10 * 60 * 1000);

  if (!rateAllowed) {
    return res.status(429).json({
      status: 'error',
      message: 'Too many sponsorship submissions from this source. Please try again later.',
    });
  }

  try {
    const validation = validateSponsorshipPayload(req.body || {});
    if (!validation.ok) {
      return res.status(400).json({ status: 'error', message: validation.message });
    }

    const screening = screenSponsorshipPayload(validation.value);

    const created = await prisma.sponsorshipSubmission.create({
      data: {
        project_name: validation.value.projectName,
        token_address: validation.value.tokenAddress,
        chain: validation.value.chain,
        website: validation.value.website,
        twitter: validation.value.twitter,
        telegram_or_discord: validation.value.telegramOrDiscord,
        team_contact: validation.value.teamContact,
        request_type: validation.value.requestType,
        budget_or_allocation: validation.value.budgetOrAllocation,
        lp_details: validation.value.lpDetails,
        why_fit: validation.value.whyFit,
        disclaimer_accepted: validation.value.disclaimerAccepted,
        screening_risk_level: screening.riskLevel,
        screening_flags: screening.flags,
        screening_summary: screening.summary,
        screening_recommended_status: screening.recommendedStatus,
        status: screening.reviewState,
      },
    });

    return res.status(201).json({
      status: 'accepted',
      submissionId: created.id,
      reviewState: screening.reviewState,
      screening,
      message:
        screening.reviewState === 'rejected'
          ? 'Submission received and rejected by automated safety screening. Review is not endorsement.'
          : 'Submission received for review. Review is not endorsement and approval is discretionary.',
    });
  } catch (error) {
    console.error('POST /api/sponsorships error:', error?.message || error);
    return res
      .status(500)
      .json({ status: 'error', message: 'Failed to create sponsorship submission.' });
  }
});

export default router;
