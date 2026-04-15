import * as fs from 'fs';

const p = '/data/.openclaw/workspace/HEARTBEAT.md';
let code = fs.readFileSync(p, 'utf-8');

code = code.replace(
  "`social-engine` is completely stable since the upgrade 2 hours ago. ✅ STABLE.",
  "`social-engine` is OFFLINE (Stopped via PM2) due to Twitter API Error 402 (Credits Depleted). ❌ NEEDS ATTENTION."
);

fs.writeFileSync(p, code);
