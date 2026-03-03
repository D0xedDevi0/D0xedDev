/**
 * ML Bridge — Connects TypeScript scam detector to Python ML inference server
 *
 * Usage in onchain-analyzer.ts:
 *   import { getMLPrediction } from '../../ml/inference/ml_bridge';
 *   const mlResult = await getMLPrediction(tokenData);
 *   if (mlResult.available) {
 *     // Blend ML score with rule-based score
 *     const blendedScore = safetyScore * 0.6 + (1 - mlResult.isScamProbability) * 100 * 0.4;
 *   }
 *
 * The ML server must be running at ML_INFERENCE_URL (default: http://localhost:5050).
 * Start it with: python -m ml.inference.predict
 *
 * Graceful degradation: if the ML server is unreachable (2-second timeout),
 * getMLPrediction returns { available: false } and the scam detector
 * continues using only its rule-based score.
 */

export interface MLPrediction {
  /** Probability that the token is a scam (0.0 – 1.0) */
  isScamProbability: number;
  /** Human-readable verdict */
  prediction: 'safe' | 'suspicious' | 'scam';
  /** Confidence of the prediction (probability of the winning class) */
  confidence: number;
  /** Semantic version of the model that produced this prediction */
  modelVersion: string;
  /** false when the ML server is unreachable — caller should fall back to rules */
  available: boolean;
}

/** Token data shape accepted by the ML inference server. */
export interface TokenFeatures {
  safetyScore: number;
  initialLiquidityEth: number;
  riskFlagCount: number;
  hasMintFunction: boolean;
  hasPauseFunction: boolean;
  topHolderPct: number;
  holderCount: number;
  contractVerified: boolean;
}

const ML_INFERENCE_URL =
  process.env.ML_INFERENCE_URL || 'http://localhost:5050';

/** Timeout (ms) for calls to the ML inference server. */
const ML_TIMEOUT_MS = 2_000;

/**
 * Query the ML inference server for a scam-probability score.
 *
 * @param tokenData - On-chain token metrics from the scam detector.
 * @returns MLPrediction with `available: false` when the server is unreachable.
 */
export async function getMLPrediction(
  tokenData: TokenFeatures,
): Promise<MLPrediction> {
  const unavailable: MLPrediction = {
    isScamProbability: 0,
    prediction: 'safe',
    confidence: 0,
    modelVersion: 'unknown',
    available: false,
  };

  // Translate camelCase TypeScript fields to snake_case Python feature names
  const features = {
    safety_score: tokenData.safetyScore,
    initial_liquidity_eth: tokenData.initialLiquidityEth,
    risk_flag_count: tokenData.riskFlagCount,
    has_mint_function: tokenData.hasMintFunction ? 1 : 0,
    has_pause_function: tokenData.hasPauseFunction ? 1 : 0,
    top_holder_pct: tokenData.topHolderPct,
    holder_count: tokenData.holderCount,
    contract_verified: tokenData.contractVerified ? 1 : 0,
  };

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), ML_TIMEOUT_MS);

    let response: Response;
    try {
      response = await fetch(`${ML_INFERENCE_URL}/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ features }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeoutId);
    }

    if (!response.ok) {
      // Server is up but returned an error — treat as unavailable
      return unavailable;
    }

    const data = (await response.json()) as {
      is_scam_probability?: number;
      prediction?: string;
      confidence?: number;
      model_version?: string;
    };

    const isScamProbability = Number(data.is_scam_probability ?? 0);
    const rawPrediction = data.prediction ?? 'safe';

    const prediction: MLPrediction['prediction'] =
      rawPrediction === 'scam'
        ? 'scam'
        : rawPrediction === 'suspicious'
          ? 'suspicious'
          : 'safe';

    return {
      isScamProbability,
      prediction,
      confidence: Number(data.confidence ?? 0),
      modelVersion: String(data.model_version ?? 'v1.0'),
      available: true,
    };
  } catch (_err) {
    // Network error, timeout, or JSON parse failure → graceful degradation
    return unavailable;
  }
}

/**
 * Check whether the ML inference server is reachable and the model is loaded.
 *
 * @returns true if the server responds with `{ status: "ok", model_loaded: true }`.
 */
export async function checkMLServerHealth(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), ML_TIMEOUT_MS);

    let response: Response;
    try {
      response = await fetch(`${ML_INFERENCE_URL}/health`, {
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeoutId);
    }

    if (!response.ok) return false;
    const data = (await response.json()) as { status?: string; model_loaded?: boolean };
    return data.status === 'ok' && data.model_loaded === true;
  } catch (_err) {
    return false;
  }
}
