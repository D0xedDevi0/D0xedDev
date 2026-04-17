/**
 * Social Engine — Homoglyph Detector
 *
 * Unicode/homoglyph-aware pattern matching for D0xedDev's social engine.
 * Detects visually similar characters from Cyrillic, Greek, Latin-like, and
 * fullwidth ASCII ranges that attackers use to bypass keyword filters.
 *
 * Exports:
 *   normalizeHomoglyphs(text) → string
 *   detectHomoglyphs(text)    → HomoglyphResult
 */

// ─── Types ────────────────────────────────────────────────────────────────────

/** Result of homoglyph detection on a text string. */
export type HomoglyphResult = {
  /** Whether any homoglyph substitutions were detected. */
  hasHomoglyphs: boolean;
  /** The text with all homoglyphs replaced by their ASCII equivalents. */
  normalizedText: string;
  /** Details of each substitution that was made. */
  substitutions: Array<{
    original: string;
    normalized: string;
    position: number;
  }>;
};

// ─── Homoglyph map ────────────────────────────────────────────────────────────

/**
 * Static mapping of visually similar Unicode characters to their ASCII
 * equivalents. Covers Cyrillic, Greek, Latin-like, and fullwidth ASCII.
 */
const HOMOGLYPH_MAP: Record<string, string> = {
  // Cyrillic lowercase
  'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c',
  'у': 'y', 'х': 'x', 'і': 'i', 'ј': 'j', 'һ': 'h',
  // Cyrillic uppercase
  'А': 'A', 'В': 'B', 'Е': 'E', 'К': 'K', 'М': 'M',
  'Н': 'H', 'О': 'O', 'Р': 'P', 'С': 'C', 'Т': 'T', 'Х': 'X',

  // Greek lowercase
  'α': 'a', 'ε': 'e', 'ο': 'o', 'ι': 'i', 'κ': 'k',
  'ν': 'v', 'ρ': 'p', 'τ': 't', 'υ': 'u', 'ω': 'w',
  // Greek uppercase
  'Α': 'A', 'Β': 'B', 'Ε': 'E', 'Η': 'H', 'Ι': 'I',
  'Κ': 'K', 'Μ': 'M', 'Ν': 'N', 'Ο': 'O', 'Ρ': 'P',
  'Τ': 'T', 'Υ': 'Y', 'Χ': 'X', 'Ζ': 'Z',

  // Latin-like
  'ɑ': 'a', 'ɡ': 'g', 'ꜱ': 's', 'ſ': 's',

  // Fullwidth ASCII lowercase (U+FF41 – U+FF5A)
  'ａ': 'a', 'ｂ': 'b', 'ｃ': 'c', 'ｄ': 'd', 'ｅ': 'e',
  'ｆ': 'f', 'ｇ': 'g', 'ｈ': 'h', 'ｉ': 'i', 'ｊ': 'j',
  'ｋ': 'k', 'ｌ': 'l', 'ｍ': 'm', 'ｎ': 'n', 'ｏ': 'o',
  'ｐ': 'p', 'ｑ': 'q', 'ｒ': 'r', 'ｓ': 's', 'ｔ': 't',
  'ｕ': 'u', 'ｖ': 'v', 'ｗ': 'w', 'ｘ': 'x', 'ｙ': 'y',
  'ｚ': 'z',
};

// ─── Exports ──────────────────────────────────────────────────────────────────

/**
 * Replace all known homoglyph characters in `text` with their ASCII
 * equivalents. Returns a clean, normalized string suitable for regex matching.
 *
 * @param text  Raw input text that may contain homoglyphs.
 * @returns     The normalized text with homoglyphs replaced.
 */
export function normalizeHomoglyphs(text: string): string {
  let result = '';
  for (const char of text) {
    result += HOMOGLYPH_MAP[char] ?? char;
  }
  return result;
}

/**
 * Detect homoglyph characters in `text` and return a detailed result
 * including the normalized text and every substitution position.
 *
 * @param text  Raw input text to scan for homoglyphs.
 * @returns     A `HomoglyphResult` with substitution details.
 */
export function detectHomoglyphs(text: string): HomoglyphResult {
  const substitutions: HomoglyphResult['substitutions'] = [];
  let normalizedText = '';
  let position = 0;

  for (const char of text) {
    const replacement = HOMOGLYPH_MAP[char];
    if (replacement !== undefined) {
      substitutions.push({ original: char, normalized: replacement, position });
      normalizedText += replacement;
    } else {
      normalizedText += char;
    }
    position++;
  }

  return {
    hasHomoglyphs: substitutions.length > 0,
    normalizedText,
    substitutions,
  };
}
