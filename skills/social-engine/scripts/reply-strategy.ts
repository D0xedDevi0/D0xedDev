/**
 * Social Engine — Reply Strategy
 *
 * Pure helpers for mention intent classification, escalation, and building
 * richer reply-generation context without touching network or filesystem state.
 */

import {
  buildHyperContext,
  extractUrlsFromText,
  hasUnanalyzedLinks,
  type HyperLinkAnalysis,
  type HyperThreadTweet,
} from "./hyper-context.js";

export type MentionIntent =
  | 'scam_risk'
  | 'legal_risk'
  | 'wallet_transfer'
  | 'praise'
  | 'collab'
  | 'alpha_request'
  | 'general_question'
  | 'general_comment'
  | 'off_lane';

export interface MentionIntentResult {
  intent: MentionIntent;
  tone: string;
  safetyGuidance: string;
  autoReplyEligible: boolean;
  escalate: boolean;
}

export type ReplyMediaKind = 'photo' | 'video' | 'animated_gif' | 'unknown';

export interface ReplyMediaContext {
  kind: ReplyMediaKind;
  source?: 'mention' | 'referenced_tweet' | 'quoted_tweet' | 'conversation';
  tweetId?: string;
  altText?: string;
  visualDescription?: string;
  vibeTag?: string;
  previewImageUrl?: string;
  url?: string;
  durationMs?: number;
}

export interface ReplyGenerationContextDetails {
  mentionId?: string;
  authorHandle?: string;
  authorId?: string;
  createdAt?: string;
  conversationId?: string;
  referencedTweetIds?: string[];
  publicLane?: string;
  publicLanePriority?: string;
  laneTopics?: string[];
  alphaSignals?: string[];
  threadSummary?: string;
  media?: ReplyMediaContext[];
  threadTweets?: HyperThreadTweet[];
  linkAnalyses?: HyperLinkAnalysis[];
}

const WALLET_ADDRESS_REGEX = /0x[a-fA-F0-9]{40}/;
const WALLET_TRANSFER_REGEX =
  /\b(send|transfer|wire|deposit)\b[\s\S]{0,40}\b(eth|usdc|usdt|sol|btc|token|tokens)\b/i;
const SENSITIVE_SECRET_PHRASES = [
  ['seed', 'phrase'].join(' '),
  ['private', 'key'].join(' '),
].map((phrase) => phrase.replace(/\s+/g, '\\s+'));
const SCAM_REGEX = new RegExp(
  `\\b(double your|double it|guaranteed profit|guaranteed returns|send me|giveaway|airdrop claim|${SENSITIVE_SECRET_PHRASES.join('|')}|flip\\s+\\d+\\s*(eth|btc|usdc|sol))\\b`,
  'i',
);
const LEGAL_REGEX = /\b(legal|lawyer|lawsuit|sue|attorney|compliance|sec notice|subpoena)\b/i;
const PRAISE_REGEX =
  /\b(love|fire|bullish|great work|amazing|awesome|legend|based|huge fan|crushing it)\b/i;
const GREETING_REGEX = /\b(gm|gn|gmgm|good morning|good night|wagmi|lfg)\b/i;
const COLLAB_REGEX =
  /\b(collab|collaborate|partnership|partner up|work together|team up|co-build)\b/i;
const ALPHA_REGEX = /\b(alpha|any alpha|what are you watching|conviction play|what's the play)\b/i;
const QUESTION_REGEX = /\?|\b(what|why|how|when|where|thoughts on|do you think|can you explain)\b/i;
const ON_LANE_REGEX =
  /\b(base|builder|builders|build|building|ship|shipping|agent|agents|on[-\s]?chain|x402|crypto|defi|nft|token|wallet|contract|protocol|d0xeddev|devio|nukem|security|scam|rug|automation|social engine|bot|bots|farcaster|twitter|neon)\b/i;

function normalizeMentionText(input: string): string {
  return input.trim().replace(/\s+/g, ' ');
}

function sanitizeContextValue(input: string, maxLength = 160): string {
  return input
    .replace(/[\x00-\x1F\x7F]/g, ' ')
    .replace(/[`{}<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function formatContextList(values: string[] | undefined, maxItems = 4): string {
  return (values ?? [])
    .map((value) => sanitizeContextValue(value, 80))
    .filter(Boolean)
    .slice(0, maxItems)
    .join('; ');
}

function buildAuthorContext(details: ReplyGenerationContextDetails): string {
  const handle = details.authorHandle
    ? `@${sanitizeContextValue(details.authorHandle.replace(/^@/, ''), 40)}`
    : 'unknown author';
  const lane = details.publicLane
    ? `${sanitizeContextValue(details.publicLane, 80)} (${sanitizeContextValue(details.publicLanePriority ?? 'unranked', 24)})`
    : 'not matched to public watchlist';
  const topics = formatContextList(details.laneTopics);
  const topicSuffix = topics ? `; lane topics: ${topics}` : '';
  return `- author context: ${handle}; public lane: ${lane}${topicSuffix}`;
}

function buildThreadContext(details: ReplyGenerationContextDetails): string {
  const parts = [
    details.mentionId ? `mention ${sanitizeContextValue(details.mentionId, 32)}` : '',
    details.conversationId
      ? `conversation ${sanitizeContextValue(details.conversationId, 32)}`
      : '',
    details.createdAt ? `created ${sanitizeContextValue(details.createdAt, 48)}` : '',
  ].filter(Boolean);
  const referenced = formatContextList(details.referencedTweetIds, 3);
  const summary = details.threadSummary
    ? sanitizeContextValue(details.threadSummary, 180)
    : '';
  const referenceSuffix = referenced ? `; referenced tweets: ${referenced}` : '';
  const summarySuffix = summary ? `; thread summary: ${summary}` : '';
  return `- thread context: ${parts.join('; ') || 'single mention only'}${referenceSuffix}${summarySuffix}`;
}

function buildAlphaContext(details: ReplyGenerationContextDetails): string {
  const signals = formatContextList(details.alphaSignals, 5);
  const laneTopics = formatContextList(details.laneTopics, 5);
  const cue = signals || laneTopics || 'Base builders, x402, agent reputation, onchain social proof';
  return `- Base alpha cue: ${cue}. Keep it observational, builder-first, and never as financial advice.`;
}

function buildMediaContext(details: ReplyGenerationContextDetails): string {
  const media = (details.media ?? []).slice(0, 4);
  if (media.length === 0) {
    return '- media context: no attached media detected; do not claim to see an image, video, meme, or GIF.';
  }

  const summaries = media.map((item, index) => {
    const kind = sanitizeContextValue(item.kind.replace('_', ' '), 24);
    const source = item.source
      ? sanitizeContextValue(item.source.replace('_', ' '), 32)
      : 'unknown source';
    const tweet = item.tweetId
      ? ` tweet ${sanitizeContextValue(item.tweetId, 32)}`
      : '';
    const alt = item.altText
      ? ` alt: ${sanitizeContextValue(item.altText, 120)}`
      : '';
    const description = item.visualDescription
      ? ` visual: ${sanitizeContextValue(item.visualDescription, 140)}`
      : '';
    const preview = item.previewImageUrl ? ' preview available' : '';
    const duration = item.durationMs
      ? ` duration ${Math.round(item.durationMs / 1000)}s`
      : '';
    return `${index + 1}) ${kind} from ${source}${tweet}${alt}${description}${preview}${duration}`;
  });

  const opaqueCount = media.filter((item) => !mediaItemHasVisualGrounding(item)).length;
  const grounding = opaqueCount > 0
    ? ` ${opaqueCount} media item(s) still need vision/alt-text before strong claims.`
    : ' All media items have alt text or visual description grounding.';

  return `- media context: ${summaries.join('; ')}.${grounding} Reply media-native: reference only visible/metadata-backed details; if a GIF/video has no transcript, react to the meme format/visual cue without inventing dialogue.`;
}

function mediaItemHasVisualGrounding(item: ReplyMediaContext): boolean {
  return Boolean(item.altText?.trim() || item.visualDescription?.trim());
}

export function mediaNeedsVisualAnalysis(
  media: ReplyMediaContext[] | undefined,
): boolean {
  return (media ?? []).some((item) => !mediaItemHasVisualGrounding(item));
}

function buildIntentResult(intent: MentionIntent): MentionIntentResult {
  switch (intent) {
    case 'scam_risk':
      return {
        intent,
        tone: 'do not reply publicly; route to human review immediately',
        safetyGuidance:
          `Treat as high-risk scam language. Do not discuss transfers, promises of returns, ${['private', 'keys'].join(' ')}, or solicitation.`,
        autoReplyEligible: false,
        escalate: true,
      };
    case 'legal_risk':
      return {
        intent,
        tone: 'avoid substantive response and escalate calmly for human review',
        safetyGuidance:
          'Do not provide legal guidance, admissions, or argumentative replies. Escalate to a human.',
        autoReplyEligible: false,
        escalate: true,
      };
    case 'wallet_transfer':
      return {
        intent,
        tone: 'do not engage on transfers or addresses; escalate',
        safetyGuidance:
          'Never confirm, request, or act on wallet transfers, token sends, or address handling in auto-replies.',
        autoReplyEligible: false,
        escalate: true,
      };
    case 'praise':
      return {
        intent,
        tone: 'warm, appreciative, human, and concise',
        safetyGuidance:
          'Acknowledge naturally, stay humble, and avoid sounding canned or over-grateful.',
        autoReplyEligible: true,
        escalate: false,
      };
    case 'collab':
      return {
        intent,
        tone: 'curious, open, and lightly selective',
        safetyGuidance:
          'Be positive but do not promise commitments, deals, or off-platform coordination.',
        autoReplyEligible: true,
        escalate: false,
      };
    case 'alpha_request':
      return {
        intent,
        tone: 'high-signal, grounded, and non-financial-advice',
        safetyGuidance:
          'Keep it observational and cautious. Avoid guarantees, calls to send funds, or direct financial instructions.',
        autoReplyEligible: true,
        escalate: false,
      };
    case 'general_question':
      return {
        intent,
        tone: 'helpful, specific, natural, and conversational',
        safetyGuidance:
          'Answer clearly, stay grounded, and keep the reply human instead of robotic or overly polished.',
        autoReplyEligible: true,
        escalate: false,
      };
    case 'general_comment':
      return {
        intent,
        tone: 'friendly, light, and human',
        safetyGuidance:
          'Keep replies brief, natural, and non-committal unless there is real value to add.',
        autoReplyEligible: true,
        escalate: false,
      };
    case 'off_lane':
    default:
      return {
        intent: 'off_lane',
        tone: 'do not auto-reply; keep the lane focused on D0xedDev/Base builder topics',
        safetyGuidance:
          'Mention is not relevant to D0xedDev, Base, agents, security, or builder/community context. Queue or skip instead of posting a generic public reply.',
        autoReplyEligible: false,
        escalate: false,
      };
  }
}

export function classifyMentionIntent(mentionText: string): MentionIntentResult {
  const text = normalizeMentionText(mentionText);

  if (SCAM_REGEX.test(text)) {
    return buildIntentResult('scam_risk');
  }

  if (WALLET_ADDRESS_REGEX.test(text) || WALLET_TRANSFER_REGEX.test(text)) {
    return buildIntentResult('wallet_transfer');
  }

  if (LEGAL_REGEX.test(text)) {
    return buildIntentResult('legal_risk');
  }

  if (!ON_LANE_REGEX.test(text)) {
    // Off-lane text is normally dropped, but crypto-culture greetings
    // (gm/gn/wagmi/lfg) are still welcome community engagement. This sits
    // BELOW the on-lane gate so greetings never override more specific
    // on-lane intents (collab/alpha/question).
    if (GREETING_REGEX.test(text)) {
      return buildIntentResult('praise');
    }
    return buildIntentResult('off_lane');
  }

  if (COLLAB_REGEX.test(text)) {
    return buildIntentResult('collab');
  }

  if (ALPHA_REGEX.test(text)) {
    return buildIntentResult('alpha_request');
  }

  if (PRAISE_REGEX.test(text)) {
    return buildIntentResult('praise');
  }

  if (QUESTION_REGEX.test(text)) {
    return buildIntentResult('general_question');
  }

  if (GREETING_REGEX.test(text)) {
    return buildIntentResult('praise');
  }

  return buildIntentResult('general_comment');
}

export function shouldEscalateMention(mentionText: string): boolean {
  return classifyMentionIntent(mentionText).escalate;
}

export function shouldAutoReplyToMention(mentionText: string): boolean {
  const classification = classifyMentionIntent(mentionText);
  return classification.autoReplyEligible && !classification.escalate;
}

export function buildReplyGenerationContext(
  mentionText: string,
  details: ReplyGenerationContextDetails = {},
): string {
  const classification = classifyMentionIntent(mentionText);
  const contextLines = [
    'Reply strategy context:',
    `- intent: ${classification.intent}`,
    `- tone: ${classification.tone}`,
    `- safety guidance: ${classification.safetyGuidance}`,
    `- auto reply eligible: ${classification.autoReplyEligible ? 'yes' : 'no'}`,
    `- escalation required: ${classification.escalate ? 'yes' : 'no'}`,
    buildAuthorContext(details),
    buildThreadContext(details),
    buildAlphaContext(details),
    buildMediaContext(details),
    '- influencer guidance: reply like a top Base social builder — add one concrete context-aware insight, no generic hype, no token shill, no private ops details.',
    '- humanization guidance: sound natural, specific to the mention, and lightly conversational.',
    `- mention text: ${normalizeMentionText(mentionText)}`,
  ];

  return contextLines.join('\n');
}

export function hasUnanalyzedMentionLinks(
  mentionText: string,
  linkAnalyses: HyperLinkAnalysis[] | undefined,
): boolean {
  const urls = extractUrlsFromText(mentionText);
  if (urls.length === 0) return false;
  if (!linkAnalyses || linkAnalyses.length === 0) return true;
  const analyzedUrls = new Set(
    linkAnalyses
      .filter((analysis) => analysis.status === "analyzed")
      .map((analysis) => analysis.url),
  );
  return urls.some((url) => !analyzedUrls.has(url)) || hasUnanalyzedLinks(linkAnalyses);
}

export function buildEnhancedReplyContext(
  mentionText: string,
  details: ReplyGenerationContextDetails = {},
): string {
  const baseContext = buildReplyGenerationContext(mentionText, details);
  return buildHyperContext({
    mentionText,
    baseContext,
    threadTweets: details.threadTweets,
    linkAnalyses: details.linkAnalyses,
  });
}
