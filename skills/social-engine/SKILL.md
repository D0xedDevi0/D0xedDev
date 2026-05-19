# 🐦 Social Engine Skill — D0xedDev

## Purpose

The Social Engine is the Twitter/X automation layer for the D0xedDev agent. It:

1. **Generates** tweets in the D0xedDev (Devio) persona voice using LLM content generation
2. **Schedules** posts on a configurable interval with topic and style rotation
3. **Monitors** @mentions and generates context-aware auto-replies
4. **Logs** all posted tweets and engagement for analytics and deduplication

---

## Architecture

```
PERSONA.md + lib/persona-loader.ts
        │
        ▼
  content-generator.ts      ← LLM-powered tweet/reply generation
        │
        ├──────────────────► scheduler.ts         ← timed post rotation
        │                           │
        │                           ▼
        │                     twitter-client.ts   ← Twitter API v2 calls
        │
        └──────────────────► mention-monitor.ts   ← @mention poll + auto-reply
                                    │
                                    ▼
                              twitter-client.ts

All coordinated by ──────────► social-engine.ts   ← orchestrator
```

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `SOCIAL_DRY_RUN` | `true` | Set to `false` to enable live posting |
| `SOCIAL_POST_INTERVAL_MINUTES` | `60` | Minutes between scheduled posts |
| `TWITTER_API_KEY` | *(required for live)* | Twitter OAuth 1.0a app key |
| `TWITTER_API_SECRET` | *(required for live)* | Twitter OAuth 1.0a app secret |
| `TWITTER_ACCESS_TOKEN` | *(required for live)* | User access token |
| `TWITTER_ACCESS_SECRET` | *(required for live)* | User access token secret |
| `TWITTER_BEARER_TOKEN` | *(required for live)* | App-only bearer token (for search/read) |
| `OPENROUTER_API_KEY` | *(required)* | LLM API key (used for content generation) |

---

## Running the Social Engine

### Dry Run (default — safe, no real posts)

```bash
# SOCIAL_DRY_RUN is true by default
npx tsx skills/social-engine/scripts/start-engine.ts
```

In dry-run mode the engine generates content via LLM and logs what it *would* post, but never calls the Twitter API.

### Live Mode

```bash
# In your .env:
# SOCIAL_DRY_RUN=false
# TWITTER_API_KEY=...
# TWITTER_API_SECRET=...
# TWITTER_ACCESS_TOKEN=...
# TWITTER_ACCESS_SECRET=...
# TWITTER_BEARER_TOKEN=...
# OPENROUTER_API_KEY=...
npx tsx skills/social-engine/scripts/start-engine.ts
```

> ⚠️ **Always run in dry-run mode first.** Review generated content before enabling live posting.

---

## Content Types

| Style | Description | Example topics |
|---|---|---|
| `shitpost` | Short, punchy, based humor | "Building in public is the only way" |
| `alpha` | Market insights with NFA disclaimer | "Aerodrome ve(3,3) deep dive" |
| `scam-alert` | Rug/scam warnings | "New honeypot patterns to watch" |
| `community` | Inclusive engagement posts | "GM to all based builders" |

---

## Safety Filters

The content generator includes a safety filter that blocks output containing:
- Direct buy/sell instructions
- Guaranteed profit claims
- Private key or seed phrase mentions
- Other high-risk phrases

4. **Market narrative planner:** Convert market conditions and scanner summaries into risk-on/risk-off/mixed/observe social narrative focus with `buildMarketNarrativePlan(...)`. This is advisory only and always emits `draft_review` copy.

---

## Data Files

| File | Description |
|---|---|
| `data/posted-tweets.json` | Log of all posted tweets (last 1000) — for dedup + analytics |
| `data/engagement-log.json` | Replies, likes, and retweets tracking (last 500) |

---

## Rate Limiting

The Twitter client tracks remaining API calls per endpoint and sleeps automatically when near the limit. Twitter API v2 free tier limits: 500K tweets/month, 100 reads/month per endpoint.
