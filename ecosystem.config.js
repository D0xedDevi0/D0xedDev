module.exports = {
  apps: [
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
