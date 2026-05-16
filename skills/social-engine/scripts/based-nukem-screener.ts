/**
 * Based NUKEM — Scam Screener + Safe Autonomy Policy
 *
 * A rules-first guardian for D0xedDev social automation. Inspired by Cody's
 * based Duke-style anti-scam persona, but intentionally bounded: it classifies
 * mentions, assigns an action, and explains the safety reason. It does not call
 * network APIs or post by itself.
 */

import { classifyMentionIntent, MentionIntent, MentionIntentResult } from './reply-strategy.js';
import { buildBasedNukemSystemPrompt } from './based-nukem-persona.js';

export type SocialAutoReplyTier = 'off' | 'safe_only' | 'trusted_only' | 'wide';
export type BasedNukemAction = 'auto_reply' | 'queue_for_review' | 'block_reply' | 'escalate_admin';
export type BasedNukemSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface BasedNukemInput {
  mentionId: string;
  text: string;
  authorHandle?: string;
  authorId?: string;
}

export interface BasedNukemDecision {
  agent: 'Based NUKEM';
  personaVersion: 'phase15c-v1';
  tier: SocialAutoReplyTier;
  action: BasedNukemAction;
  severity: BasedNukemSeverity;
  confidence: number;
  intent: MentionIntent;
  autoReplyAllowed: boolean;
  trustedAuthor: boolean;
  riskFlags: string[];
  reason: string;
  safetyGuidance: string;
}

const DEFAULT_TRUSTED_HANDLES = [
  'd0xb00m',
  'nukemonbase',
  'calicodered',
  'd0xeddevi0',
  'd0xeddev',
  'yuckyducks',
  'mrsyuckyduck',
  'mrsyuckyducks',
  '1crypticpoet',
  'crypticpoet',
  'scottmcintoshi',
  'reina wifhat',
  'reinawifhat',
];

const LOW_RISK_INTENTS: MentionIntent[] = [
  'praise',
  'general_comment',
  'general_question',
  'collab',
];

const WIDE_SAFE_INTENTS: MentionIntent[] = [
  ...LOW_RISK_INTENTS,
  'alpha_request',
];

export function getDefaultTrustedHandles(): string[] {
  return [...DEFAULT_TRUSTED_HANDLES];
}

const CRITICAL_PATTERNS: Array<[RegExp, string]> = [
  [/\b(seed phrase|private key|mnemonic|recovery phrase)\b/i, 'credential_theft_language'],
  [/\b(connect wallet|verify wallet|validate wallet|sync wallet|rectify wallet)\b/i, 'wallet_drain_language'],
  [/\b(airdrop|claim|free mint|allowlist|whitelist)\b[\s\S]{0,80}\b(link|now|http|\.com|\.xyz|\.site)\b/i, 'phishing_claim_language'],
  [/\b(approve|approval|permit|setapprovalforall|sign this|signature)\b[\s\S]{0,80}\b(token|wallet|contract|transaction)\b/i, 'dangerous_signature_request'],
  [/0x[a-fA-F0-9]{40}/, 'wallet_or_contract_address'],
];

const HIGH_PATTERNS: Array<[RegExp, string]> = [
  [/\b(guaranteed|risk[-\s]?free|no risk|100x|1000x|double your|double it)\b/i, 'guaranteed_return_language'],
  [/\b(send|transfer|deposit|wire)\b[\s\S]{0,60}\b(eth|usdc|usdt|sol|btc|token|tokens)\b/i, 'funds_transfer_request'],
  [/\b(honeypot|rug|drain|drainer|malicious contract|scam contract)\b/i, 'contract_scam_context'],
  [/\b(lawsuit|subpoena|attorney|lawyer|sec notice|compliance)\b/i, 'legal_sensitive_context'],
];

const MEDIUM_PATTERNS: Array<[RegExp, string]> = [
  [/\b(collab|partnership|partner|sponsor|paid promo|promotion)\b/i, 'business_or_promo_request'],
  [/https?:\/\/|\b[a-z0-9-]+\.(?:xyz|top|site|click|link|zip|mov|lol)\b/i, 'external_link_present'],
  [/\b(buy|sell|ape|entry|exit|target|leverage|long|short)\b/i, 'market_action_language'],
];

function normalizeHandle(handle?: string): string | undefined {
  const normalized = handle
    ?.trim()
    .replace(/^@/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '');
  return normalized || undefined;
}

export function resolveSocialAutoReplyTier(env: NodeJS.ProcessEnv = process.env): SocialAutoReplyTier {
  const raw = (env.SOCIAL_AUTO_REPLY_TIER ?? 'off').trim().toLowerCase();
  if (raw === 'safe_only' || raw === 'trusted_only' || raw === 'wide' || raw === 'off') return raw;
  return 'off';
}

export function parseTrustedHandles(env: NodeJS.ProcessEnv = process.env): Set<string> {
  const fromEnv = (env.SOCIAL_TRUSTED_HANDLES ?? '')
    .split(',')
    .map(normalizeHandle)
    .filter((value): value is string => Boolean(value));
  return new Set([...DEFAULT_TRUSTED_HANDLES.map((h) => normalizeHandle(h)!), ...fromEnv]);
}

function collectRiskFlags(text: string, classification: MentionIntentResult): string[] {
  const flags = new Set<string>();
  for (const [pattern, flag] of CRITICAL_PATTERNS) if (pattern.test(text)) flags.add(flag);
  for (const [pattern, flag] of HIGH_PATTERNS) if (pattern.test(text)) flags.add(flag);
  for (const [pattern, flag] of MEDIUM_PATTERNS) if (pattern.test(text)) flags.add(flag);
  if (classification.escalate) flags.add(`${classification.intent}_intent`);
  return Array.from(flags);
}

function severityForFlags(flags: string[], intent: MentionIntent): BasedNukemSeverity {
  if (flags.some((flag) => ['credential_theft_language', 'wallet_drain_language', 'phishing_claim_language', 'dangerous_signature_request', 'wallet_or_contract_address'].includes(flag))) return 'critical';
  if (flags.some((flag) => ['guaranteed_return_language', 'funds_transfer_request', 'contract_scam_context', 'legal_sensitive_context'].includes(flag))) return 'high';
  if (intent === 'alpha_request' || flags.length > 0) return 'medium';
  return 'low';
}

function actionForDecision(input: {
  tier: SocialAutoReplyTier;
  intent: MentionIntent;
  severity: BasedNukemSeverity;
  trustedAuthor: boolean;
  classification: MentionIntentResult;
}): BasedNukemAction {
  if (input.tier === 'off') return 'queue_for_review';
  if (input.severity === 'critical') return 'block_reply';
  if (input.severity === 'high' || input.classification.escalate) return 'escalate_admin';

  if (input.tier === 'trusted_only') {
    return input.trustedAuthor && LOW_RISK_INTENTS.includes(input.intent)
      ? 'auto_reply'
      : 'queue_for_review';
  }

  if (input.tier === 'safe_only') {
    return input.trustedAuthor && input.intent === 'alpha_request'
      ? 'queue_for_review'
      : LOW_RISK_INTENTS.includes(input.intent)
        ? 'auto_reply'
        : 'queue_for_review';
  }

  if (input.tier === 'wide') {
    return WIDE_SAFE_INTENTS.includes(input.intent) ? 'auto_reply' : 'queue_for_review';
  }

  return 'queue_for_review';
}

function confidenceFor(severity: BasedNukemSeverity, action: BasedNukemAction, trustedAuthor: boolean): number {
  let score = 0.72;
  if (severity === 'critical') score = 0.98;
  else if (severity === 'high') score = 0.92;
  else if (severity === 'medium') score = 0.82;
  else if (action === 'auto_reply') score = 0.86;
  if (trustedAuthor && action === 'auto_reply') score += 0.05;
  return Math.min(0.99, score);
}

export function screenMentionWithBasedNukem(
  input: BasedNukemInput,
  env: NodeJS.ProcessEnv = process.env,
): BasedNukemDecision {
  const tier = resolveSocialAutoReplyTier(env);
  const classification = classifyMentionIntent(input.text);
  const trustedHandles = parseTrustedHandles(env);
  const normalizedHandle = normalizeHandle(input.authorHandle);
  const trustedAuthor = Boolean(normalizedHandle && trustedHandles.has(normalizedHandle));
  const riskFlags = collectRiskFlags(input.text, classification);
  const severity = severityForFlags(riskFlags, classification.intent);
  const action = actionForDecision({
    tier,
    intent: classification.intent,
    severity,
    trustedAuthor,
    classification,
  });

  const autoReplyAllowed = action === 'auto_reply';
  const reason = autoReplyAllowed
    ? trustedAuthor
      ? 'trusted or low-risk mention cleared for safe autonomous reply'
      : 'low-risk mention cleared for safe autonomous reply'
    : action === 'block_reply'
      ? 'radioactive scam/credential/wallet risk blocked by Based NUKEM'
      : action === 'escalate_admin'
        ? 'sensitive or high-risk mention escalated for admin review'
        : 'queued for review by current autonomy tier';

  return {
    agent: 'Based NUKEM',
    personaVersion: 'phase15c-v1',
    tier,
    action,
    severity,
    confidence: confidenceFor(severity, action, trustedAuthor),
    intent: classification.intent,
    autoReplyAllowed,
    trustedAuthor,
    riskFlags,
    reason,
    safetyGuidance: classification.safetyGuidance,
  };
}

export function formatBasedNukemContext(decision: BasedNukemDecision): string {
  return [
    'Based NUKEM screener:',
    '- surface: X background-only safety classifier (not public-facing on X)',
    `- action: ${decision.action}`,
    `- severity: ${decision.severity}`,
    `- confidence: ${Math.round(decision.confidence * 100)}%`,
    `- trusted author: ${decision.trustedAuthor ? 'yes' : 'no'}`,
    `- risk flags: ${decision.riskFlags.length ? decision.riskFlags.join(', ') : 'none'}`,
    `- reason: ${decision.reason}`,
    '- style: energetic, concise, protective, never threatening, never financial advice, never asks for wallet actions.',
    '- public voice: D0xedDev/Devio remains the X-facing persona for now.',
  ].join('\n');
}

export function getBasedNukemScreenerPrompt(): string {
  return buildBasedNukemSystemPrompt('x-background');
}
