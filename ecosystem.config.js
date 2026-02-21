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
};
