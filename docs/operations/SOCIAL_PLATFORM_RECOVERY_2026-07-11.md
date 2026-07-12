# Social Platform Recovery — 2026-07-11

## X / Twitter

OAuth 1 identity and write credentials are valid for `@D0xedDevi0`. Both the user mention timeline and recent-search probes fail with:

- HTTP `402 Payment Required`
- problem type: `credits-depleted`
- detail: `credits depleted`

Required operator action: add pay-per-use credits in the X Developer Console for the app backing `@D0xedDevi0`, then rerun the read-only probes. This is not a code or OAuth-scope failure.

Until credits are restored:

- Keep scheduled writes bounded and deduplicated.
- Do not promise mention monitoring or autonomous replies.
- The listener can stay active, but its repeated 402 logs should be rate-limited or paused during control-plane consolidation.

## Farcaster / Neynar

The previous signer UUID returns `Signer not found`. A replacement signer has been generated and is in `generated` status, but it cannot publish until registered and approved for the D0xedDev Farcaster account.

Neynar's managed-signer flow requires one of:

1. A Farcaster developer mnemonic to generate and register a signed key request, followed by approval in Warpcast; or
2. A Sign in with Neynar/compatible authorization flow that yields an approval URL.

No cast has been published. Do not replace the production signer UUID until the new signer reaches `approved` status.

## Discord

Bot identity is valid. A bounded `DiscordAdapter` is being added with:

- dry-run default;
- explicit channel ID requirement;
- shared `SOCIAL_LIVE_POSTING_APPROVED` gate for writes;
- injectable fetcher and tests proving no network call in dry-run.

Before live deployment, provide/configure a dedicated Discord channel ID and confirm the bot has only the minimum permissions required (`View Channel`, `Send Messages`, optionally `Read Message History`).

## Telegram

`@BasedNUKEMbot` identity is valid and the bot process is running. Keep allowed-chat and safe-only reply controls enabled.

## Identity posture

Devio is D0xedDev's AI co-creator and co-developer. Social output can be natural, personable, and consistent, but must not falsely claim biological humanity or hide the automated nature of account operation when disclosure is relevant.
