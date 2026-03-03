module.exports = {
  apps: [
    {
      name: 'devio-social-engine',
      script: 'npx',
      args: 'tsx skills/social-engine/scripts/start-engine.ts',
      cwd: '/data/.openclaw/workspace',
      env: {
        NODE_ENV: 'production',
        SOCIAL_DRY_RUN: 'true',
      },
      watch: false,
      autorestart: true,
      max_restarts: 10,
      restart_delay: 30000,
      error_file: '/var/log/pm2/social-engine-error.log',
      out_file: '/var/log/pm2/social-engine-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    },
    {
      name: 'devio-x402-server',
      script: 'devio-x402-server/index.js',
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      watch: false,
      env: {
        NODE_ENV: 'production',
      },
      error_file: '/var/log/pm2/server-error.log',
      out_file: '/var/log/pm2/server-out.log',
    },
  ],

  deploy: {
    production: {
      user: 'deploy',
      host: 'your-vps-ip',
      ref: 'origin/main',
      repo: 'git@github.com:BasedNUKEM/D0XEDDEV.git',
      path: '/var/www/d0xeddev',
      'post-deploy': 'npm install && npx prisma migrate deploy && pm2 reload ecosystem.config.js --env production',
    },
  },
};

// ── Cron Jobs ─────────────────────────────────────────────────────────────────
// PM2 v5+ supports cron via pm2-cron-job. For earlier versions, add to crontab:
//
//   0 */4 * * * cd /var/www/d0xeddev && npx tsx scripts/anchor-handoff-chain.ts batch 10 >> /var/log/pm2/anchor-out.log 2>> /var/log/pm2/anchor-error.log
//
// Or configure with pm2-cron-job:
//
//   {
//     name: 'anchor-handoff-chain',
//     description: 'Anchor completed task handoff chains to Base L2',
//     cron: '0 */4 * * *',  // Every 4 hours
//     script: 'npx tsx scripts/anchor-handoff-chain.ts batch 10',
//     exec_mode: 'fork',
//     error_file: '/var/log/pm2/anchor-error.log',
//     out_file: '/var/log/pm2/anchor-out.log',
//   }
/**
 * ecosystem.config.js
 * --------------------
 * PM2 process manager configuration.
 *
 * Manages:
 *   - ml-server   : Flask ML inference server (ml/server.py)
 *   - ml-retrain  : Nightly model retraining cron job (ml/pipelines/retrain.py)
 *
 * Usage:
 *   pm2 start ecosystem.config.js          # start all apps
 *   pm2 reload ecosystem.config.js         # zero-downtime reload
 *   pm2 logs ml-retrain                    # view retrain logs
 *   pm2 start ml-retrain --only ml-retrain # manual retrain trigger
 * -------------------
 * PM2 Ecosystem File — D0xedDev Agent Hub
 *
 * Manages two processes:
 *   1. x402-server  — Express / x402 payment API  (Node.js)
 *   2. ml-server    — Flask ML inference server    (Python 3)
 *
 * Usage
 * -----
 *   pm2 start ecosystem.config.js            # start all
 *   pm2 reload ecosystem.config.js           # graceful reload (zero-downtime for Node)
 *   pm2 stop ecosystem.config.js             # stop all
 *   pm2 status                               # view running processes
 *   pm2 logs                                 # tail all logs
 *   pm2 save && pm2 startup                  # persist across reboots
 *
 * Deploy
 * ------
 *   pm2 deploy ecosystem.config.js production
 *
 * See docs/PM2_ECOSYSTEM.md for the full scaling and operations guide.
 */

module.exports = {
  apps: [
    {
      name: 'ml-server',
      script: 'python3',
      args: '-m ml.server',
      cwd: '.',
      interpreter: 'none',
      env: {
        ML_MODEL_SERVER_PORT: '5001',
      },
      error_file: '/var/log/pm2/ml-server-error.log',
      out_file: '/var/log/pm2/ml-server-out.log',
      autorestart: true,
      watch: false,
    },
    {
      name: 'ml-retrain',
      script: 'python3',
      args: '-m ml.pipelines.retrain',
      cwd: '.',
      interpreter: 'none',
      // Run nightly at 2 AM to retrain with latest trading history
      cron_restart: '0 2 * * *',
      autorestart: false,
      watch: false,
      exec_mode: 'fork',
      error_file: '/var/log/pm2/ml-retrain-error.log',
      out_file: '/var/log/pm2/ml-retrain-out.log',
    },
  ],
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
      error_file: '/var/log/pm2/x402-server-error.log',
      out_file: '/var/log/pm2/x402-server-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      watch: false,
      ignore_watch: ['node_modules', 'data', '.git'],
      max_restarts: 5,
      min_uptime: '10s',
      merge_logs: true,
    },

    // ========== Agent Batch Payout Cron (2 AM daily) ==========
    {
      name: 'batch-payout-job',
      script: 'scripts/batch-payout-cron.js',
      instances: 1,
      exec_mode: 'fork',
      // Run once daily at 2 AM to process queued agent commission payouts
      cron_restart: '0 2 * * *',
      autorestart: false,
      watch: false,
      error_file: '/var/log/pm2/batch-payout-error.log',
      out_file: '/var/log/pm2/batch-payout-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    },

    // ========== ML Inference Server ==========
    {
      name: 'ml-server',
      script: 'ml/server.py',
      interpreter: 'python3',
      instances: 1, // Increase to 2-3 for load balancing — each worker loads the model independently (~400 MB RAM each); see docs/PM2_ECOSYSTEM.md
      exec_mode: 'fork',
      env: {
        FLASK_ENV: 'production',
        PYTHONUNBUFFERED: 1, // Ensure logs are not buffered
      },
      max_memory_restart: '800M',
      error_file: '/var/log/pm2/ml-server-error.log',
      out_file: '/var/log/pm2/ml-server-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      watch: false,
      ignore_watch: ['node_modules', '__pycache__', '.git', 'ml/models'],
      max_restarts: 10,
      min_uptime: '15s', // Give Python time to load model on start
      merge_logs: true,
      autorestart: true,
      listen_timeout: 3000,
    },
  ],

  // ========== Deployment Settings ==========
  deploy: {
    production: {
      user: 'ubuntu',
      host: 'api.d0xeddev.com',
      ref: 'origin/main',
      repo: 'https://github.com/BasedNUKEM/D0XEDDEV.git',
      path: '/data/.openclaw/workspace',
      'post-deploy': 'npm install && pm2 reload ecosystem.config.js --env production',
    },
  },
};
