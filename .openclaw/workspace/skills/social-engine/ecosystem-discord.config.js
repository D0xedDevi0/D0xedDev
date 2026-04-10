module.exports = {
  apps: [{
    name: 'discord-bot',
    script: 'npx',
    args: 'tsx scripts/discord-bot.ts',
    cwd: '/data/.openclaw/workspace/skills/social-engine',
    interpreter: 'none',
    autorestart: true,
    watch: false,
    max_restarts: 10,
    error_file: '../../logs/pm2/discord-bot-error.log',
    out_file: '../../logs/pm2/discord-bot-out.log'
  }]
};
