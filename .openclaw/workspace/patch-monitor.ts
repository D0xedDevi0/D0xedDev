import * as fs from 'fs';

const p = '/data/.openclaw/workspace/skills/social-engine/scripts/mention-monitor.ts';
let code = fs.readFileSync(p, 'utf-8');

if (!code.includes("tavilySearch")) {
  code = code.replace(
    "import { generateReply } from './content-generator.js';",
    "import { generateReply } from './content-generator.js';\nimport { tavilySearch } from './web-search.js';"
  );
}

const injection = `
      if (mention.referencedTweets && mention.referencedTweets.length > 0) {
        const replyRef = mention.referencedTweets.find(rt => rt.type === 'replied_to');
        if (replyRef) {
          const parentTweet = await getTweet(replyRef.id);
          if (parentTweet) {
            deepContext += \`Parent Tweet context: "\${parentTweet.text}"\\n\`;
          }
        }
      }

      // Automatically search for alpha if there is a ticker ($XYZ) or contract address (0x...)
      const tickerMatch = mention.text.match(/\\$[A-Za-z0-9]+/g);
      const addressMatch = mention.text.match(/0x[a-fA-F0-9]{40}/g) || mention.text.match(/[1-9A-HJ-NP-Za-km-z]{32,44}/g); // Also simple catch for Solana addresses just in case

      if (tickerMatch || addressMatch) {
        const queryTerms = [];
        if (tickerMatch) queryTerms.push(...tickerMatch);
        if (addressMatch) queryTerms.push(...addressMatch);
        
        console.log(\`[mention-monitor] Found ticker/address. Searching for alpha: \${queryTerms.join(' ')}\`);
        const searchResult = await tavilySearch(queryTerms.join(' ') + ' crypto project details info token rug scam latest news');
        if (searchResult) {
          deepContext += \`\\nAlpha/Research on mentioned project: \${searchResult.slice(0, 500)}\\n\`;
        }
      }
`;

code = code.replace(
  `      if (mention.referencedTweets && mention.referencedTweets.length > 0) {
        const replyRef = mention.referencedTweets.find(rt => rt.type === 'replied_to');
        if (replyRef) {
          const parentTweet = await getTweet(replyRef.id);
          if (parentTweet) {
            deepContext += \`Parent Tweet context: "\${parentTweet.text}"\\n\`;
          }
        }
      }`,
  injection
);

fs.writeFileSync(p, code);
