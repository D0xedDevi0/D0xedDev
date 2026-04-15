const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, 'ecosystem.config.js');
let content = fs.readFileSync(file, 'utf8');

if (!content.includes('trading-engine')) {
  const tradingEngineBlock = `
    // ========== Trading Engine ==========
    {
      name: 'trading-engine',
      script: 'npx',
      args: 'tsx skills/trading-engine/scripts/start-engine.ts',
      cwd: '.',
      interpreter: 'none',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
        TRADING_DRY_RUN: 'true'
      },
      error_file: './logs/pm2/trading-engine-error.log',
      out_file: './logs/pm2/trading-engine-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      watch: false,
      max_restarts: 10,
      min_uptime: '15s',
      merge_logs: true,
      autorestart: true,
    },`;
  
  content = content.replace('apps: [', 'apps: [' + tradingEngineBlock);
  fs.writeFileSync(file, content);
  console.log('Patched ecosystem.config.js');
} else {
  console.log('Already patched.');
}
