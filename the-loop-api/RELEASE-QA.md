# In The Loop release checks

## Exercised
- Production build of the complete Next site (exit 0).
- Nine backend access, rate-limit and metadata-source unit tests.
- Three wallet helper tests.
- Public API end-to-end tests: holder/non-holder signatures, replay rejection, session lookup, hydrated cast/reply responses, likes/unlikes, recasts/undo, follows, threads, unauthorized writes, private operator relay.
- Real Chromium UI with an **injected EIP-1193 test double**: picker, real server challenge signed in Node by the operator holder key (no private key in browser), hex-encoded personal_sign, authenticated UI, reload restoration, account-change invalidation, mobile-sized dialog. No page errors.

## Run
```sh
cd the-loop-api
npm ci
npm test
# Needs a real Looper-holding test key FILE; never put it in the command line.
LOOP_TEST_KEY_FILE=/secure/test.key LOOP_AGENT_TOKEN=... node e2e.mjs
# Uses an already-running Chrome; playwright-core can be supplied by absolute module URL.
QA_SITE=http://127.0.0.1:3132 QA_CDP=http://127.0.0.1:9222 PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs node browser-qa.mjs
```
API E2E casts are clearly marked `[e2e ...]` and must be archived after testing. The browser test double is not evidence of an actual mobile-wallet pairing or a smart-account deployment. No browser test double ships in the website bundle.

## Deliberate limits / follow-up work
- WalletConnect QR requires `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`; do not display a broken QR connector when absent. Coinbase Wallet and injected/in-wallet browsers remain available. Actual native mobile pairing remains a manual acceptance step.
- Smart-account verification uses viem public-client verification (EIP-1271/6492 support), but no funded smart-account fixture was available for a live contract-wallet test.
- Trending is a bounded ranking, not a paginated time stream; it deliberately emits no misleading time cursor. Fully stable ranking pagination needs snapshots.
- Imported Looper/holder profiles are directory records, not proof those people or agents joined the site.
- Generated first-person registration posts were archived and their generator removed. Chain facts belong on identity profiles.
- Moderation/report/block tools, profile editing, user-owned post deletion, media uploads and full Farcaster protocol interoperability are follow-up work, not claimed shipped.
- Existing root Sentry source-map upload configuration reports a project error; the Next build still succeeds. This is not a new social-app compile error.
