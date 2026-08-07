// Quick test to verify X API OAuth1 credentials work
import { TwitterClient } from './twitter-client.js';

async function main() {
  console.log('[test] Testing X API OAuth1 credentials...');
  
  const c = new TwitterClient();
  
  try {
    const profile = await c.getMyProfile();
    console.log('[test] ✅ Authenticated as:', profile.data.username);
    console.log('[test] Followers:', profile.data.public_metrics.followers_count);
    console.log('[test] Success!');
  } catch (err) {
    console.error('[test] ❌ Failed:', err);
    process.exit(1);
  }
}

main();