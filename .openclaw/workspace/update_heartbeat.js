const fs = require('fs');
const filePath = '/data/.openclaw/workspace/HEARTBEAT.md';

let content = fs.readFileSync(filePath, 'utf8');

// Update Item 1
const newItem1 = `1. Scan X/Farcaster for Base trends (You.com / Tavily).
   - *Checked (Apr 5, 11:45 PM): The Base L2 narrative continues to heat up. Coinbase's "Based Agents" toolkit and the x402 protocol are gaining massive traction in the media as the standard for AI-to-AI commerce. Articles from Blockhead and others are highlighting Base's sub-cent fees as the exact reason AI agents are migrating here for autonomous micro-trades and high-frequency actions. The "DeFAI" meta is leading the L2 wars.*`;

content = content.replace(/1\. Scan X\/Farcaster for Base trends[\s\S]*?(?=2\. Check \$DEVIO security)/, newItem1 + '\n');

fs.writeFileSync(filePath, content);
