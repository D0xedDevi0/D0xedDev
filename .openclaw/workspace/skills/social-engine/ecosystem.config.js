module.exports = {
  apps: [{
    name: 'social-engine',
    script: 'npx',
    args: 'tsx skills/social-engine/scripts/start-engine.ts',
    cwd: '/data/.openclaw/workspace',
    interpreter: 'none',
    autorestart: true,
    watch: false,
    max_restarts: 10,
    error_file: './logs/pm2/social-engine-error.log',
    out_file: './logs/pm2/social-engine-out.log',
    env: {
      SOCIAL_DRY_RUN: 'false'
    }
  }]
};
