import { TrenchDigest } from './trench-reader.js';

/**
 * Convert structured Trench digest into Devio-style narrative hooks
 * for the social engine to generate authentic posts
 */
export function convertTrenchToNarrative(digest: TrenchDigest): string {
  const hooks: string[] = [];

  // Headline hook - the "thesis" style
  if (digest.headlines?.length) {
    const headline = digest.headlines[0];
    hooks.push(`thesis: ${headline}`);
  }

  // Coin narrative
  if (digest.coins?.length) {
    const coin = digest.coins[0];
    hooks.push(`onchain pulse: ${coin.name} ${coin.fdvs[0]} FDV +${coin.pumpPercent}% — narrative shift detected`);
  }

  // Builder angle
  if (digest.builders?.length) {
    const builder = digest.builders[0];
    hooks.push(`builder angle: ${builder}`);
  }

  // Culture hook
  if (digest.culture?.length) {
    const culture = digest.culture[0];
    hooks.push(`culture beat: ${culture}`);
  }

  return hooks.join(' | ');
}

/**
 * Generate a single Devio-style hook from Trench content
 */
export function generateTrenchHook(digest: TrenchDigest): string {
  // Pick the most interesting angle and frame it as a narrative hook
  if (digest.headlines?.[0]) {
    return `alpha: ${digest.headlines[0]}`;
  }
  if (digest.coins?.[0]) {
    const c = digest.coins[0];
    return `alpha: ${c.name} ${c.fdvs[0]} FDV +${c.pumpPercent}% — base memecoin narrative cooking`;
  }
  return 'alpha: base ecosystem update';
}