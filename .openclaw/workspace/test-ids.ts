import { searchMentions } from './skills/social-engine/scripts/twitter-client';
import fs from 'fs';
import path from 'path';
import * as dotenv from 'dotenv';
dotenv.config();

async function run() {
  const mentions = await searchMentions();
  const logStr = fs.readFileSync(path.join(process.cwd(), 'skills/social-engine/data/engagement-log.json'), 'utf-8');
  const log = JSON.parse(logStr);
  const replied = new Set(log.filter((x: any) => x.type === 'reply').map((x: any) => x.targetTweetId));
  
  console.log("Latest 5 mention IDs:");
  for (let i = 0; i < Math.min(5, mentions.length); i++) {
    console.log(`ID: ${mentions[i].id}, in log? ${replied.has(mentions[i].id)}`);
  }
}
run();
