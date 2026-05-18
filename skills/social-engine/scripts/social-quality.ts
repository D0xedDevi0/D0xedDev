export type SocialTextQualityReason =
  | 'empty'
  | 'too_short'
  | 'too_few_words'
  | 'too_long'
  | 'dangling_tail'
  | 'dangling_punctuation'
  | 'missing_terminal_signal'
  | 'repetitive_recent_phrase'
  | 'near_duplicate_recent_reply';

export interface SocialTextQualityResult {
  ok: boolean;
  text: string;
  reason?: SocialTextQualityReason;
  detail?: string;
}

export interface RepetitionCheckResult {
  repetitive: boolean;
  reason?: 'repetitive_recent_phrase' | 'near_duplicate_recent_reply';
  phrase?: string;
  similarity?: number;
}

const TERMINAL_SIGNAL_REGEX = /[.!?…🟦😎🦞🔥🚀💰🧠⚡)]$/;
const DANGLING_TAIL_REGEX = /\b(?:a|an|the|and|or|but|if|when|with|without|to|for|from|of|in|on|at|by|about|that|this|these|those|keep|lets?|let's|gonna|wanna|into|between|your|my|our|their|his|her|before|after|while|because|charts?|coffee|hitting)\s*$/i;
const DANGLING_PUNCTUATION_REGEX = /[,;:—-]\s*$/;
const WORD_REGEX = /[a-z0-9][a-z0-9'’-]*/gi;
const GENERIC_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'you', 'your', 'are', 'but', 'not',
  'all', 'our', 'from', 'into', 'like', 'just', 'got', 'has', 'have', 'was',
  'were', 'they', 'them', 'its', 'it', 'hit', 'run', 'back', 'let', 'lets',
  "let's", 'fam', 'yooo', 'yessir', 'appreciate', 'clean', 'signal', 'zero',
  'filler', 'timeline', 'loud', 'pure', 'energy', 'bro', 'big', 'mode',
]);

export function cleanSocialText(text: string): string {
  return text
    .replace(/^\s*(?:reply|tweet|post)\s*:\s*/i, '')
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)[0]
    ?.replace(/^(["'“”‘’`]+)|(["'“”‘’`]+)$/g, '')
    .replace(/\s+/g, ' ')
    .trim() ?? '';
}

export function validateSocialTextQuality(
  text: string,
  options: { maxLength: number; minLength?: number; minWords?: number } = { maxLength: 280 },
): SocialTextQualityResult {
  const cleaned = cleanSocialText(text);
  const minLength = options.minLength ?? 12;
  const minWords = options.minWords ?? 5;

  if (!cleaned) return { ok: false, text: cleaned, reason: 'empty' };
  if (cleaned.length > options.maxLength) {
    return { ok: false, text: cleaned, reason: 'too_long', detail: `${cleaned.length}/${options.maxLength}` };
  }
  if (cleaned.length < minLength) {
    return { ok: false, text: cleaned, reason: 'too_short', detail: `${cleaned.length}/${minLength}` };
  }

  const words = cleaned.match(WORD_REGEX) ?? [];
  if (words.length < minWords) {
    return { ok: false, text: cleaned, reason: 'too_few_words', detail: `${words.length}/${minWords}` };
  }

  if (DANGLING_PUNCTUATION_REGEX.test(cleaned)) {
    return { ok: false, text: cleaned, reason: 'dangling_punctuation' };
  }
  if (DANGLING_TAIL_REGEX.test(cleaned)) {
    return { ok: false, text: cleaned, reason: 'dangling_tail' };
  }
  if (!TERMINAL_SIGNAL_REGEX.test(cleaned)) {
    return { ok: false, text: cleaned, reason: 'missing_terminal_signal' };
  }

  return { ok: true, text: cleaned };
}

function tokenize(text: string): string[] {
  return (text.toLowerCase().match(WORD_REGEX) ?? [])
    .map((word) => word.replace(/[’]/g, "'"))
    .filter((word) => word.length > 2);
}

function uniqueTokens(text: string): Set<string> {
  return new Set(tokenize(text));
}

function jaccard(a: Set<string>, b: Set<string>): number {
  const union = new Set<string>();
  Array.from(a).forEach((token) => union.add(token));
  Array.from(b).forEach((token) => union.add(token));
  if (union.size === 0) return 0;
  let intersection = 0;
  Array.from(a).forEach((token) => {
    if (b.has(token)) intersection += 1;
  });
  return intersection / union.size;
}

function phraseCounts(recentReplies: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const reply of recentReplies) {
    const tokens = tokenize(reply).filter((token) => !GENERIC_STOPWORDS.has(token));
    const seenInReply = new Set<string>();
    for (const token of tokens) {
      if (token.includes('-') && token.length >= 6) {
        seenInReply.add(token);
      }
    }
    for (let size = 2; size <= 3; size += 1) {
      for (let index = 0; index <= tokens.length - size; index += 1) {
        const phrase = tokens.slice(index, index + size).join(' ');
        if (phrase.length < 9) continue;
        seenInReply.add(phrase);
      }
    }
    Array.from(seenInReply).forEach((phrase) => {
      counts.set(phrase, (counts.get(phrase) ?? 0) + 1);
    });
  }
  return counts;
}

export function summarizeRecentReplyPhrases(recentReplies: string[], limit = 8): string {
  const ranked = Array.from(phraseCounts(recentReplies).entries())
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([phrase]) => phrase);
  return ranked.join(', ');
}

export function isReplyTooRepetitive(
  candidate: string,
  recentReplies: string[],
  options: { phraseThreshold?: number; similarityThreshold?: number } = {},
): RepetitionCheckResult {
  const cleaned = cleanSocialText(candidate).toLowerCase();
  const phraseThreshold = options.phraseThreshold ?? 2;
  const similarityThreshold = options.similarityThreshold ?? 0.6;

  for (const [phrase, count] of Array.from(phraseCounts(recentReplies).entries())) {
    if (count >= phraseThreshold && cleaned.includes(phrase)) {
      return { repetitive: true, reason: 'repetitive_recent_phrase', phrase };
    }
  }

  const candidateTokens = uniqueTokens(cleaned);
  for (const reply of recentReplies) {
    const similarity = jaccard(candidateTokens, uniqueTokens(reply));
    if (similarity >= similarityThreshold) {
      return { repetitive: true, reason: 'near_duplicate_recent_reply', similarity };
    }
  }

  return { repetitive: false };
}
