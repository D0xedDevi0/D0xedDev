import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { checkRateLimit } from '../middleware/rate-limit.js';

const router = Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');

/**
 * GET /api/ml/model-stats — 0.02 USDC
 *
 * Returns ML model metadata: version, training data size, feature importances,
 * accuracy metrics, last retrain timestamp, and lifetime prediction count.
 */
router.get('/ml/model-stats', async (req, res) => {
  if (!checkRateLimit(req.ip)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }

  try {
    const evalPath = path.join(REPO_ROOT, 'ml', 'models', 'evaluation.json');
    const retrainLogPath = path.join(REPO_ROOT, 'ml', 'models', 'retrain_log.json');
    const modelPath = path.join(REPO_ROOT, 'ml', 'models', 'model.joblib');

    // Check model exists
    const modelExists = fs.existsSync(modelPath);
    if (!modelExists) {
      return res.status(503).json({
        status: 'error',
        message: 'ML model not trained yet. Run: python -m ml.pipelines.train',
      });
    }

    // Load evaluation results
    let evalData = null;
    if (fs.existsSync(evalPath)) {
      try {
        evalData = JSON.parse(fs.readFileSync(evalPath, 'utf8'));
      } catch {
        // Ignore parse errors
      }
    }

    // Load retrain log
    let retrainLog = [];
    if (fs.existsSync(retrainLogPath)) {
      try {
        retrainLog = JSON.parse(fs.readFileSync(retrainLogPath, 'utf8'));
        if (!Array.isArray(retrainLog)) retrainLog = [];
      } catch {
        // Ignore parse errors
      }
    }

    const lastRetrain = retrainLog.length > 0
      ? retrainLog[retrainLog.length - 1]
      : null;

    const modelStat = fs.statSync(modelPath);

    res.json({
      status: 'success',
      data: {
        model_version: 'v1.0',
        model_path: 'ml/models/model.joblib',
        model_trained_at: modelStat.mtime.toISOString(),
        training_data_size: evalData?.n_test_samples
          ? evalData.n_test_samples * 4  // rough estimate from 25% test split
          : null,
        roc_auc: evalData?.roc_auc ?? null,
        precision: evalData?.precision ?? null,
        recall: evalData?.recall ?? null,
        feature_importances: evalData?.feature_importances ?? {},
        last_evaluated_at: evalData?.evaluated_at ?? null,
        last_retrain: lastRetrain
          ? {
              retrained_at: lastRetrain.retrained_at,
              n_samples: lastRetrain.n_samples,
              roc_auc: lastRetrain.roc_auc,
              model_saved: lastRetrain.model_saved,
            }
          : null,
        total_retrains: retrainLog.length,
        features: [
          'liquidity_score',
          'holder_concentration_risk',
          'contract_trust_score',
          'flag_density',
          'safety_normalized',
          'holder_count_log',
        ],
      },
    });
  } catch (err) {
    console.error('GET /api/ml/model-stats error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to load ML model stats.' });
  }
});

export default router;
