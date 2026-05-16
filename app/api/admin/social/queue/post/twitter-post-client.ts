export interface TweetResult {
  id: string;
  text: string;
  dryRun: boolean;
}

type TwitterApiConstructor = new (config: unknown) => {
  v2: {
    tweet: (
      text: string,
      options?: { reply?: { in_reply_to_tweet_id: string } },
    ) => Promise<{ data: { id: string; text: string } }>;
  };
};

function isDryRun(): boolean {
  return process.env.SOCIAL_DRY_RUN !== "false";
}

function liveWriteApproved(): boolean {
  return process.env.SOCIAL_LIVE_POSTING_APPROVED === "APPROVE EXECUTION";
}

function assertLiveWriteApproved(): void {
  if (isDryRun()) return;
  if (liveWriteApproved()) return;
  throw new Error(
    "Live X/Twitter posting is locked. Required: SOCIAL_LIVE_POSTING_APPROVED=APPROVE EXECUTION.",
  );
}

function getTwitterWriteConfig() {
  return {
    apiKey: process.env.TWITTER_API_KEY || process.env.X_API_KEY,
    apiSecret: process.env.TWITTER_API_SECRET || process.env.X_API_SECRET,
    accessToken: process.env.TWITTER_ACCESS_TOKEN || process.env.X_ACCESS_TOKEN,
    accessSecret:
      process.env.TWITTER_ACCESS_SECRET ||
      process.env.TWITTER_ACCESS_TOKEN_SECRET ||
      process.env.X_ACCESS_SECRET ||
      process.env.X_ACCESS_TOKEN_SECRET,
  };
}

async function getTwitterApiConstructor(): Promise<TwitterApiConstructor> {
  const mod = await import("twitter-api-v2");
  return mod.TwitterApi as unknown as TwitterApiConstructor;
}

async function getClient() {
  const config = getTwitterWriteConfig();
  if (
    !config.apiKey ||
    !config.apiSecret ||
    !config.accessToken ||
    !config.accessSecret
  ) {
    throw new Error(
      "Twitter write credentials missing. Set TWITTER_API_KEY/TWITTER_API_SECRET/TWITTER_ACCESS_TOKEN/TWITTER_ACCESS_SECRET or X_* aliases.",
    );
  }

  const TwitterApi = await getTwitterApiConstructor();
  return new TwitterApi({
    appKey: config.apiKey,
    appSecret: config.apiSecret,
    accessToken: config.accessToken,
    accessSecret: config.accessSecret,
  });
}

export async function replyToTweet(
  tweetId: string,
  text: string,
): Promise<TweetResult> {
  if (text.length > 280) {
    throw new Error(`Reply too long: ${text.length} chars (max 280)`);
  }

  if (isDryRun()) {
    return { id: `dry-${Date.now()}`, text, dryRun: true };
  }

  assertLiveWriteApproved();

  const client = await getClient();
  const result = await client.v2.tweet(text, {
    reply: { in_reply_to_tweet_id: tweetId },
  });

  return { id: result.data.id, text: result.data.text, dryRun: false };
}
