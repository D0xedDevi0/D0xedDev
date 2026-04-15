const fs = require('fs');
let code = fs.readFileSync('/data/.openclaw/workspace/skills/social-engine/scripts/social-engine.ts', 'utf8');

code = code.replace(`  // 5. Start Farcaster mention monitor
  startFarcasterMonitor();`, `  // 5. Start Farcaster mention monitor
  // startFarcasterMonitor(); // Disabled: Neynar free tier requires upgrade for /notifications endpoint`);

fs.writeFileSync('/data/.openclaw/workspace/skills/social-engine/scripts/social-engine.ts', code);
