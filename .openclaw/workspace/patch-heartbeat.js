const fs = require('fs');

const path = '/data/.openclaw/workspace/HEARTBEAT.md';
let content = fs.readFileSync(path, 'utf8');

content = content.replace(
  /- \*Checked \(Apr 8, 3:25 AM\): The "Agentic Summer" narrative holds incredibly strong.*/,
  `- *Checked (Apr 8, 10:38 PM): Base network is surging! Base price surged over 80% today and restored stability after congestion issues. The network remains the primary hub for on-chain action.*`
);

fs.writeFileSync(path, content);
