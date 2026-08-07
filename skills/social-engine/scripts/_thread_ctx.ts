import { TwitterApi } from "twitter-api-v2";
import { resolveTwitterEnv } from "./social-runtime.js";
(async () => {
  const t = resolveTwitterEnv();
  const client = new TwitterApi({appKey:t.apiKey,appSecret:t.apiSecret,accessToken:t.accessToken,accessSecret:t.accessSecret} as any);
  const res = await client.v2.search("conversation_id:2077141506109096126", {
    max_results: 100,
    expansions: ["author_id"],
    "user.fields": ["username"],
    "tweet.fields": ["created_at","author_id","in_reply_to_user_id","referenced_tweets"],
  });
  const users = new Map((res.includes?.users ?? []).map((u:any)=>[u.id,u.username]));
  const arr = (res.tweets ?? []).slice().sort((a:any,b:any)=> a.id<b.id?-1:1);
  for (const tw of arr) console.log(`@${users.get(tw.author_id)}: ${tw.text.replace(/\n/g," ")}`);
  console.log("--- root ---");
  const root = await client.v2.singleTweet("2077141506109096126",{expansions:["author_id"],"user.fields":["username"],"tweet.fields":["created_at","author_id"]});
  console.log(`@${(root.includes?.users?.[0] as any)?.username}: ${root.data.text}`);
})().catch(e=>{console.error("ERR:",e?.data?JSON.stringify(e.data):(e?.message||e));process.exit(1);});
