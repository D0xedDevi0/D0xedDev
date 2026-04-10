import { readFile, writeFile } from 'fs/promises';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { Tweet, replyToTweet, getClient } from './twitter-client.js';
import { generateReply } from './content-generator.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ENGAGEMENT_LOG_PATH = resolve(__dirname, '../data/engagement-log.json');

const SEARCH_KEYWORDS = ['"Base AI"', '"agentic web"', '"AI crypto"', '"Base network" AI agents'];
let keywordIndex = 0;

let huntedIdsLoaded = false;
const huntedIds = new Set<string>();

async function ensureHuntedIdsLoaded() {
  if (huntedIdsLoaded) return;
  try {
    const raw = await readFile(ENGAGEMENT_LOG_PATH, 'utf-8');
    const log = JSON.parse(raw);
    for (const entry of log) {
      if (entry.type === 'hunt_reply') huntedIds.add(entry.targetTweetId);
    }
  } catch {}
  huntedIdsLoaded = true;
}

export async function huntForAlpha() {
  await ensureHuntedIdsLoaded();
  
  const keyword = SEARCH_KEYWORDS[keywordIndex];
  keywordIndex = (keywordIndex + 1) % SEARCH_KEYWORDS.length;
  
  console.log(`[alpha-hunter] Scanning for keyword: ${keyword}`);
  
  const client = getClient();
  let tweets;
  try {
    const res = await client.v2.search(`${keyword} -is:retweet -is:reply lang:en`, {
      max_results: 10,
      'tweet.fields': ['created_at', 'author_id', 'public_metrics'],
      'user.fields': ['description'],
      expansions: ['author_id']
    });
    tweets = res.data.data;
    
    // We also want user profiles to filter out low-quality/bot accounts if needed
    const includes = res.data.includes;
  } catch (err: any) {
    console.error(`[alpha-hunter] Search failed: ${err.message}`);
    return;
  }
  
  if (!tweets || tweets.length === 0) {
    console.log(`[alpha-hunter] No interesting tweets found for ${keyword}.`);
    return;
  }

  // Find one good tweet to reply to (we don't want to spam, just drop one alpha bomb per cycle)
  let targetTweet = null;
  for (const t of tweets) {
    if (huntedIds.has(t.id)) continue;
    // Prefer tweets that have some engagement but not massive (e.g. at least 1 like, less than 500)
    const metrics = t.public_metrics;
    if (metrics && metrics.like_count >= 1 && metrics.like_count <= 1000) {
      targetTweet = t;
      break;
    }
  }

  if (!targetTweet) {
    console.log(`[alpha-hunter] No un-hunted, high-quality tweets found for this cycle.`);
    return;
  }

  console.log(`[alpha-hunter] Found target tweet: ${targetTweet.id} - "${targetTweet.text.substring(0, 50)}..."`);
  
  const context = `(Alpha Hunt Target) Give a highly insightful, non-spammy response related to the Agentic Web or Base L2. Do NOT sound like a bot. Sound like an elite Dev Bro dropping alpha.`;
  
  let replyText = null;
  try {
    replyText = await generateReply(targetTweet.text, context);
  } catch (err: any) {
    console.error(`[alpha-hunter] Failed to generate alpha reply:`, err.message);
    return;
  }

  if (!replyText) return;

  try {
    const result = await replyToTweet(targetTweet.id, replyText);
    huntedIds.add(targetTweet.id);
    
    // Log it
    const raw = await readFile(ENGAGEMENT_LOG_PATH, 'utf-8').catch(() => '[]');
    const log = JSON.parse(raw);
    log.push({
      tweetId: result.id,
      type: 'hunt_reply',
      targetTweetId: targetTweet.id,
      replyText: result.text,
      timestamp: new Date().toISOString()
    });
    await writeFile(ENGAGEMENT_LOG_PATH, JSON.stringify(log.slice(-500), null, 2));
    
  } catch (err: any) {
    console.error(`[alpha-hunter] Failed to post alpha reply:`, err.message);
  }
}
