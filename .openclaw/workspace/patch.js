const fs = require('fs');
let code = fs.readFileSync('/data/.openclaw/workspace/skills/social-engine/scripts/mention-monitor.ts', 'utf8');

const target = `    let replyText: string | null = null;
    try {
      replyText = await generateReply(mention.text);
    } catch (err: any) {`;

const replacement = `    // Fetch deep context for "Deep-Context X Replies"
    let deepContext = "";
    try {
      if (mention.authorId) {
        const profile = await getUserProfile(mention.authorId);
        if (profile) {
          deepContext += \`User Bio (@\${profile.username}): \${profile.description || 'No bio'}\\n\`;
        }
      }
      
      if (mention.referencedTweets && mention.referencedTweets.length > 0) {
        const replyRef = mention.referencedTweets.find(rt => rt.type === 'replied_to');
        if (replyRef) {
          const parentTweet = await getTweet(replyRef.id);
          if (parentTweet) {
            deepContext += \`Parent Tweet context: "\${parentTweet.text}"\\n\`;
          }
        }
      }
    } catch (err) {
      console.error(\`[mention-monitor] Failed to fetch deep context for \${mention.id}: \${err}\`);
    }

    let replyText: string | null = null;
    try {
      replyText = await generateReply(mention.text, deepContext);
    } catch (err: any) {`;

code = code.replace(target, replacement);
fs.writeFileSync('/data/.openclaw/workspace/skills/social-engine/scripts/mention-monitor.ts', code);
