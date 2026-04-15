const fs = require('fs');
let code = fs.readFileSync('/data/.openclaw/workspace/skills/social-engine/scripts/social-engine.ts', 'utf8');

code = code.replace(`import { pollMentions } from './mention-monitor.js';`, `import { pollMentions } from './mention-monitor.js';\nimport { pollFarcasterMentions } from './farcaster-monitor.js';`);

code = code.replace(`function startMentionMonitor() {`, `function startFarcasterMonitor() {
  const POLL_INTERVAL_MS = 10 * 60 * 1000; // 10 mins
  console.log(\`[fc-monitor] Starting — polling every \${POLL_INTERVAL_MS / 60000} mins\`);

  setInterval(async () => {
    try {
      await pollFarcasterMentions();
    } catch (err: any) {
      console.error('[fc-monitor] Polling failed:', err.message || err);
    }
  }, POLL_INTERVAL_MS);
}

function startMentionMonitor() {`);

code = code.replace(`startAlphaHunter();`, `startAlphaHunter();\n\n  // 5. Start Farcaster mention monitor\n  startFarcasterMonitor();`);

fs.writeFileSync('/data/.openclaw/workspace/skills/social-engine/scripts/social-engine.ts', code);
