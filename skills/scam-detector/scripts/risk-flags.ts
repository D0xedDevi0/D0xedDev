/**
 * Scam Detector — Risk Flags & Rule-Based Scoring Engine
 * Phase 1: Rule-based only. Phase 3 will add ML model.
 */

export type RiskLevel = 'SAFE' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface RiskFlag {
  id: string;
  label: string;
  level: RiskLevel;
  description: string;
  detected: boolean;
  value?: string | number | boolean;
}

export interface TokenRiskProfile {
  tokenAddress: string;
  tokenName?: string;
  tokenSymbol?: string;
  safetyScore: number;        // 0 (definite scam) to 100 (very safe)
  riskLevel: RiskLevel;       // overall risk level
  flags: RiskFlag[];          // all flags evaluated
  warnings: string[];         // human-readable warning messages
  recommendation: 'BUY' | 'CAUTION' | 'AVOID' | 'BLOCK';
  analyzedAt: string;         // ISO timestamp
}

/** Deduction per severity level */
const DEDUCTIONS: Record<Exclude<RiskLevel, 'SAFE'>, number> = {
  CRITICAL: 40,
  HIGH: 25,
  MEDIUM: 15,
  LOW: 5,
};

/**
 * Calculate safety score from detected risk flags.
 * Starts at 100, deducts points per detected flag, clamps to [0, 100].
 */
export function calculateSafetyScore(flags: RiskFlag[]): number {
  let score = 100;
  for (const flag of flags) {
    if (flag.detected && flag.level !== 'SAFE') {
      score -= DEDUCTIONS[flag.level];
    }
  }
  return Math.max(0, Math.min(100, score));
}

/**
 * Map a numeric score to an overall risk level.
 */
export function getRiskLevel(score: number): RiskLevel {
  if (score >= 80) return 'SAFE';
  if (score >= 60) return 'LOW';
  if (score >= 40) return 'MEDIUM';
  if (score >= 20) return 'HIGH';
  return 'CRITICAL';
}

/**
 * Derive a trading recommendation from the safety score.
 */
export function getRecommendation(score: number): TokenRiskProfile['recommendation'] {
  if (score >= 70) return 'BUY';
  if (score >= 50) return 'CAUTION';
  if (score >= 25) return 'AVOID';
  return 'BLOCK';
}
