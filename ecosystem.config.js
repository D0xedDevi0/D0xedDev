/**
 * ecosystem.config.js
 * --------------------
 * PM2 Ecosystem File — D0xedDev Agent Hub
 *
 * Manages processes:
 *   1. x402-server      — Express / x402 payment API  (Node.js)
 *   2. ml-server        — Flask ML inference server    (Python 3)
 *   3. ml-data-pipeline — Nightly Basescan data collection cron (1 AM)
 *   4. ml-retrain       — Nightly model retraining cron job (2 AM)
 *   5. batch-payout-job — Daily agent commission payout cron job
 *   6. anchor-handoff   — Anchor completed task handoff chains to Base L2
 */

module.exports = {
  apps: [
    // ========== Express / x402 API Server ==========
    {
      name: 'x402-server',
      script: 'devio-x402-server/index.js',
      instances: 1,
      exec_mode: 'cluster',
      env: {
        NODE_ENV: 'production',
      },
      max_memory_restart: '500M',
      error_file: './logs/pm2/x402-server-error.log',
      out_file: './logs/pm2/x402-server-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      watch: false,
      ignore_watch: ['node_modules', 'data', '.git'],
      max_restarts: 5,
      min_uptime: '10s',
      merge_logs: true,
    },

    // ========== ML Inference Server ==========
    {
      name: 'ml-server',
      script: 'ml/server.py',
      interpreter: 'python3',
      // args: '-m ml.server', // script path is sufficient if cwd is correct
      cwd: '.',
      instances: 1,
      exec_mode: 'fork',
      env: {
        FLASK_ENV: 'production',
        PYTHONUNBUFFERED: '1',
        ML_MODEL_SERVER_PORT: '5001',
      },
      max_memory_restart: '800M',
      error_file: './logs/pm2/ml-server-error.log',
      out_file: './logs/pm2/ml-server-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      watch: false,
      ignore_watch: ['node_modules', '__pycache__', '.git', 'ml/models'],
      max_restarts: 10,
      min_uptime: '15s',
      merge_logs: true,
      autorestart: true,
      listen_timeout: 3000,
    },

    // ========== ML Inference Server (port 5050 — TypeScript bridge) ==========
    {
      name: 'devio-ml-inference',
      script: 'python3',
      args: '-m ml.inference.predict',
      cwd: '.',
      interpreter: 'none',
      env: {
        FLASK_ENV: 'production',
        ML_MODEL_PATH: 'ml/models/model.joblib',
        ML_INFERENCE_PORT: '5050',
        PYTHONUNBUFFERED: '1',
      },
      watch: false,
      autorestart: true,
      max_restarts: 5,
      min_uptime: '10s',
      exec_mode: 'fork',
      error_file: './logs/pm2/ml-inference-error.log',
      out_file: './logs/pm2/ml-inference-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
    },

    // ========== ML Data Pipeline Cron (1 AM daily — before retrain at 2 AM) ==========
    {
      name: 'ml-data-pipeline',
      script: 'python3',
      args: 'ml/scripts/run-data-pipeline.py',
      cwd: '.',
      interpreter: 'none',
      cron_restart: '0 1 * * *',
      autorestart: false,
      watch: false,
      exec_mode: 'fork',
      error_file: './logs/pm2/ml-data-pipeline-error.log',
      out_file: './logs/pm2/ml-data-pipeline-out.log',
    },

    // ========== ML Retrain Cron (2 AM daily) ==========
    {
      name: 'ml-retrain',
      script: 'python3',
      args: '-m ml.pipelines.retrain',
      cwd: '.',
      interpreter: 'none',
      cron_restart: '0 2 * * *',
      autorestart: false,
      watch: false,
      exec_mode: 'fork',
      error_file: './logs/pm2/ml-retrain-error.log',
      out_file: './logs/pm2/ml-retrain-out.log',
    },

    // ========== Agent Batch Payout Cron (2 AM daily) ==========
    {
      name: 'batch-payout-job',
      script: 'scripts/batch-payout-cron.js',
      instances: 1,
      exec_mode: 'fork',
      cron_restart: '0 2 * * *',
      autorestart: false,
      watch: false,
      error_file: './logs/pm2/batch-payout-error.log',
      out_file: './logs/pm2/batch-payout-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    },

    // ========== Anchor Handoff Chain (Every 4 hours) ==========
    {
      name: 'anchor-handoff',
      script: 'npx',
      args: 'tsx scripts/anchor-handoff-chain.ts batch 10',
      cwd: '.',
      interpreter: 'none',
      cron_restart: '0 */4 * * *',
      autorestart: false,
      watch: false,
      exec_mode: 'fork',
      error_file: './logs/pm2/anchor-error.log',
      out_file: './logs/pm2/anchor-out.log',
    },

    // ========== Social Engine — Scheduler (posts to Twitter/Farcaster/Moltbook) ==========
    {
      name: 'social-engine',
      script: 'npx',
      args: 'tsx skills/social-engine/scripts/start-engine.ts',
      cwd: '.',
      interpreter: 'none',
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      watch: false,
      max_restarts: 5,
      min_uptime: '10s',
      max_memory_restart: '256M',
      env: {
        NODE_ENV: 'production',
        SOCIAL_DRY_RUN: 'true',
        FARCASTER_DRY_RUN: 'true',
        MOLTBOOK_DRY_RUN: 'true',
      },
      error_file: './logs/pm2/social-engine-error.log',
      out_file: './logs/pm2/social-engine-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
    },

    // ========== Social Analytics Aggregator (Every 6 hours) ==========
    {
      name: 'social-analytics',
      script: 'npx',
      args: 'tsx skills/social-engine/scripts/analytics-aggregator.ts',
      cwd: '.',
      interpreter: 'none',
      cron_restart: '0 */6 * * *',
      autorestart: false,
      watch: false,
      exec_mode: 'fork',
      max_memory_restart: '256M',
      error_file: './logs/pm2/social-analytics-error.log',
      out_file: './logs/pm2/social-analytics-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    },
  ],

  deploy: {
    production: {
      user: 'ubuntu',
      host: 'api.d0xeddev.com',
      ref: 'origin/main',
      repo: 'https://github.com/D0xedDevi0/D0XEDDEV.git',
      path: '/data/.openclaw/workspace',
      'post-deploy': 'npm install && pm2 reload ecosystem.config.js --env production',
    },
  },
};
