import { TwitterApi } from "twitter-api-v2";
import { resolveTwitterEnv } from "./social-runtime.js";
const IDS = ["2077213976635826612","2077191407086043492","2077190594842316964"];
(async () => {
  const t = resolveTwitterEnv();
  const client = new TwitterApi({
    appKey: t.apiKey, appSecret: t.apiSecret,
    accessToken: t.accessToken, accessSecret: t.accessSecret,
  } as any);
  const me = await client.v2.me({ "user.fields": ["username","name"] });
  console.log("ME:", me.data.username, "("+me.data.name+")", me.data.id);
  const res = await client.v2.tweets(IDS, {
    expansions: ["author_id","referenced_tweets.id","referenced_tweets.id.author_id"],
    "user.fields": ["username","name","description","public_metrics"],
    "tweet.fields": ["created_at","author_id","conversation_id","referenced_tweets","in_reply_to_user_id","public_metrics"],
  });
  const users = new Map((res.includes?.users ?? []).map((u:any) => [u.id, u]));
  const refTweets = new Map((res.includes?.tweets ?? []).map((x:any) => [x.id, x]));
  for (const tw of res.data ?? []) {
    const u:any = users.get(tw.author_id!);
    console.log("========================================");
    console.log(`TWEET ${tw.id}  by @${u?.username} (${u?.name}) followers=${u?.public_metrics?.followers_count}`);
    console.log(`bio: ${u?.description}`);
    console.log(`created: ${tw.created_at}  conv: ${tw.conversation_id}  metrics: ${JSON.stringify(tw.public_metrics)}`);
    console.log(`TEXT: ${tw.text}`);
    for (const ref of tw.referenced_tweets ?? []) {
      const rt:any = refTweets.get(ref.id);
      if (rt) { const ru:any = users.get(rt.author_id!); console.log(`  ↳ ${ref.type} @${ru?.username}: ${rt.text}`); }
      else console.log(`  ↳ ${ref.type} ${ref.id} (not expanded)`);
    }
  }
})().catch(e => { console.error("ERR:", e?.data ? JSON.stringify(e.data) : (e?.message||e)); process.exit(1); });
