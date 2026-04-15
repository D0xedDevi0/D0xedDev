const fs = require('fs');
let code = fs.readFileSync('/data/.openclaw/workspace/skills/social-engine/scripts/social-engine.ts', 'utf8');

code = code.replace(`import { runScheduledPost } from './scheduler.js';`, `import { runScheduledPost } from './scheduler.js';\nimport { huntForAlpha } from './alpha-hunter.js';`);

code = code.replace(`function startMentionMonitor() {`, `function startAlphaHunter() {
  const POLL_INTERVAL_MS = 45 * 60 * 1000; // 45 mins
  console.log(\`[alpha-hunter] Starting — scanning every \${POLL_INTERVAL_MS / 60000} mins\`);

  setInterval(async () => {
    try {
      await huntForAlpha();
    } catch (err: any) {
      console.error('[alpha-hunter] Polling failed:', err.message || err);
    }
  }, POLL_INTERVAL_MS);
}

function startMentionMonitor() {`);

code = code.replace(`startMentionMonitor();`, `startMentionMonitor();\n\n  // 4. Start proactive alpha hunting\n  startAlphaHunter();`);

fs.writeFileSync('/data/.openclaw/workspace/skills/social-engine/scripts/social-engine.ts', code);
