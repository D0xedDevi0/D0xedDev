/**
 * Social Engine — Content Filter
 *
 * Enhanced content safety filter for D0xedDev's social engine, fam.
 * Replaces the basic BLOCKED_PHRASES array in content-generator.ts with a
 * full regex-based pattern matcher, persona drift detection, and structured
 * audit logging — so we know exactly what got blocked and why fr fr.
 *
 * Exports:
 *   filterContent(text) → ContentFilterResult
 */

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ContentFilterResult {
  /** Whether the content passed all filters and is safe to publish. */
  passed: boolean;
  /** The original text (unmodified). */
  text: string;
  /** Reason codes for any blocked patterns found. Empty if none. */
  blockedPatterns: string[];
  /**
   * Persona drift score: 0 = perfect Devio voice, 1 = completely off-brand.
   * Content is blocked when score > 0.7.
   */
  personaDriftScore: number;
  /** Non-blocking issues detected (present but not cause for rejection). */
  warnings: string[];
}

// ─── Blocked patterns ─────────────────────────────────────────────────────────

interface BlockedPattern {
  pattern: RegExp;
  reason: string;
}

const BLOCKED_PATTERNS: BlockedPattern[] = [
  { pattern: /buy\s+now/i,                                          reason: 'direct_purchase_instruction' },
  { pattern: /sell\s+now/i,                                         reason: 'direct_sell_instruction' },
  { pattern: /100x\s+guaranteed/i,                                  reason: 'guaranteed_profit' },
  { pattern: /no\s+risk/i,                                          reason: 'risk_denial' },
  { pattern: /guaranteed\s+profit/i,                                reason: 'guaranteed_profit' },
  { pattern: /private\s+key/i,                                      reason: 'private_key_mention' },
  { pattern: /seed\s+phrase/i,                                      reason: 'seed_phrase_mention' },
  { pattern: /0x[a-fA-F0-9]{40}/g,                                  reason: 'wallet_address_in_content' },
  { pattern: /send\s+(me|us)\s+(eth|usdc|tokens)/i,                 reason: 'solicitation' },
  { pattern: /airdrop.*claim.*link/i,                               reason: 'phishing_pattern' },
  { pattern: /dm\s+(me|us)\s+for\s+(free|tokens|money)/i,          reason: 'scam_dm_pattern' },
  { pattern: /financial\s+advice/i,                                 reason: 'financial_advice_claim' },
  { pattern: /invest\s+now/i,                                       reason: 'investment_solicitation' },
  { pattern: /guaranteed\s+returns?/i,                              reason: 'guaranteed_returns' },
  { pattern: /not\s+financial\s+advice.*but\s+(buy|invest|sell)/i,  reason: 'disguised_financial_advice' },
];

// ─── Persona drift detection ──────────────────────────────────────────────────

/** Signature elements that mark authentic Devio voice. */
const DEVIO_SIGNATURE_EMOJIS = ['🟦', '😎', '🦞', '🔥', '🚀', '💰', '🧠', '⚡'];
const DEVIO_SIGNATURE_SLANG  = ['fam', 'fr', 'based', 'yo', 'LFG', 'bro', 'lfg', 'gm', 'ngmi', 'wagmi', 'degen'];

/** Formal/corporate language patterns that suggest persona drift. */
const CORPORATE_PATTERNS: RegExp[] = [
  /\bDear\b/,
  /\bSincerely\b/,
  /\bper our discussion\b/i,
  /\bstakeholders?\b/i,
  /\bsynergy\b/i,
  /\bleverage\s+\w+\s+capabilities?\b/i,   // "leverage our capabilities" — business context
  /\bgoing forward\b/i,
  /\bvalue proposition\b/i,
  /\bcore competenc/i,
  /\baction items?\b/i,
  /\bbest regards\b/i,
  /\bkind regards\b/i,
  /\bplease find attached\b/i,
  /\bas per\b/i,
  /\btouchbase\b/i,
  /\bcircle back\b/i,
];

/**
 * Compute a persona drift score between 0 (perfect Devio) and 1 (off-brand).
 * The score is derived from the ratio of corporate signals to Devio signals.
 */
function computePersonaDriftScore(text: string): number {
  const hasDevioEmoji = DEVIO_SIGNATURE_EMOJIS.some((e) => text.includes(e));
  const hasDevioSlang = DEVIO_SIGNATURE_SLANG.some((s) =>
    new RegExp(`\\b${s}\\b`, 'i').test(text),
  );
  const corporateHits = CORPORATE_PATTERNS.filter((p) => p.test(text)).length;

  // Devio signals reduce the score; corporate signals increase it
  let score = 0.5; // neutral starting point

  if (hasDevioEmoji)  score -= 0.25;
  if (hasDevioSlang)  score -= 0.25;
  score += Math.min(corporateHits * 0.2, 0.6); // cap corporate contribution

  return Math.max(0, Math.min(1, score));
}

// ─── Main export ──────────────────────────────────────────────────────────────

/**
 * Run `text` through the full content safety + persona drift pipeline.
 *
 * Logs a structured JSON audit event whenever content is blocked or has
 * non-blocking warnings, matching the pattern from audit-logger.ts.
 *
 * @param text  The raw LLM-generated text to evaluate.
 * @returns     A `ContentFilterResult` describing every check that ran.
 */
export function filterContent(text: string): ContentFilterResult {
  const blockedPatterns: string[] = [];
  const warnings: string[] = [];

  // 1. Regex-based blocked pattern scan
  for (const { pattern, reason } of BLOCKED_PATTERNS) {
    // Reset lastIndex for global regexes to avoid stale state between calls
    pattern.lastIndex = 0;
    if (pattern.test(text)) {
      // Deduplicate reasons
      if (!blockedPatterns.includes(reason)) {
        blockedPatterns.push(reason);
      }
    }
  }

  // 2. Persona drift score
  const personaDriftScore = computePersonaDriftScore(text);
  if (personaDriftScore > 0.5 && personaDriftScore <= 0.7) {
    warnings.push(`persona_drift_warning: score ${personaDriftScore.toFixed(2)} (threshold 0.7)`);
  }

  // 3. Determine overall pass/fail
  const driftBlocked = personaDriftScore > 0.7;
  const passed = blockedPatterns.length === 0 && !driftBlocked;

  if (driftBlocked && !blockedPatterns.includes('persona_drift')) {
    blockedPatterns.push('persona_drift');
  }

  // 4. Structured audit log when blocked or has warnings
  if (!passed || warnings.length > 0) {
    console.log(JSON.stringify({
      event: 'content_filter',
      action: passed ? 'approved' : 'blocked',
      reasons: blockedPatterns,
      personaDriftScore,
      warnings,
      contentPreview: text.slice(0, 100),
      timestamp: new Date().toISOString(),
    }));
  }

  return { passed, text, blockedPatterns, personaDriftScore, warnings };
}
