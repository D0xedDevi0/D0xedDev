/**
 * Social Engine — Reply Strategy
 *
 * Pure helpers for mention intent classification, escalation, and building
 * richer reply-generation context without touching network or filesystem state.
 */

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

const WALLET_ADDRESS_REGEX = /0x[a-fA-F0-9]{40}/;
const WALLET_TRANSFER_REGEX =
  /\b(send|transfer|wire|deposit)\b[\s\S]{0,40}\b(eth|usdc|usdt|sol|btc|token|tokens)\b/i;
const SCAM_REGEX =
  /\b(double your|double it|guaranteed profit|guaranteed returns|send me|giveaway|airdrop claim|seed phrase|private key|flip\s+\d+\s*(eth|btc|usdc|sol))\b/i;
const LEGAL_REGEX = /\b(legal|lawyer|lawsuit|sue|attorney|compliance|sec notice|subpoena)\b/i;
const PRAISE_REGEX =
  /\b(love|fire|bullish|great work|amazing|awesome|legend|based|huge fan|crushing it)\b/i;
const COLLAB_REGEX =
  /\b(collab|collaborate|partnership|partner up|work together|team up|co-build)\b/i;
const ALPHA_REGEX = /\b(alpha|any alpha|what are you watching|conviction play|what's the play)\b/i;
const QUESTION_REGEX = /\?|\b(what|why|how|when|where|thoughts on|do you think|can you explain)\b/i;
const ON_LANE_REGEX =
  /\b(base|builder|builders|build|building|ship|shipping|agent|agents|ai|on[-\s]?chain|x402|crypto|defi|nft|token|wallet|contract|protocol|d0xeddev|devio|based|nukem|security|scam|rug|automation|social engine|bot|bots|farcaster|twitter|neon)\b/i;

function normalizeMentionText(input: string): string {
  return input.trim().replace(/\s+/g, ' ');
}

function buildIntentResult(intent: MentionIntent): MentionIntentResult {
  switch (intent) {
    case 'scam_risk':
      return {
        intent,
        tone: 'do not reply publicly; route to human review immediately',
        safetyGuidance:
          'Treat as high-risk scam language. Do not discuss transfers, promises of returns, private keys, or solicitation.',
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

  return buildIntentResult('general_comment');
}

export function shouldEscalateMention(mentionText: string): boolean {
  return classifyMentionIntent(mentionText).escalate;
}

export function shouldAutoReplyToMention(mentionText: string): boolean {
  const classification = classifyMentionIntent(mentionText);
  return classification.autoReplyEligible && !classification.escalate;
}

export function buildReplyGenerationContext(mentionText: string): string {
  const classification = classifyMentionIntent(mentionText);

  return [
    'Reply strategy context:',
    `- intent: ${classification.intent}`,
    `- tone: ${classification.tone}`,
    `- safety guidance: ${classification.safetyGuidance}`,
    `- auto reply eligible: ${classification.autoReplyEligible ? 'yes' : 'no'}`,
    `- escalation required: ${classification.escalate ? 'yes' : 'no'}`,
    '- humanization guidance: sound natural, specific to the mention, and lightly conversational.',
    `- mention text: ${normalizeMentionText(mentionText)}`,
  ].join('\n');
}
