# Social Engine Live-Readiness Delta — 2026-05-15

## Executive Status

**Dry-run readiness:** GREEN

**Controlled live readiness:** YELLOW / GATED

**Live autonomous posting:** NOT ENABLED

**Reason:** Phase 2 confirms the social engine can boot, schedule, route, and safely fall back in dry-run mode without secrets. Dependency integrity and `X_*` / `TWITTER_*` env aliasing are verified. Live X/Twitter write/read credentials are not configured in the runtime doctor, and live mode remains blocked until credentials are installed plus explicit admin approval is granted.

## Phase 2 Acceptance Snapshot

Generated/updated: `2026-05-15T11:53:24Z`

Green checks:

- Dry-run strict doctor: PASS / `overall: ok`
- Social engine test pack: PASS — 74 assertions passed, 0 failed
- Dry-run bounded runtime boot: PASS — stayed alive until the 20s guard timeout
- Twitter/X dependency integrity: PASS — `twitter-api-v2@1.29.0`, `tsx@4.21.0` installed and manifest/lockfile aligned
- Env aliasing: PASS — synthetic `X_*` envs resolve to configured write/read/identity diagnostics without printing secrets
- Deterministic dry-run fallback: PASS — forced unavailable LLM path generated a safe fallback post
- Live-mode gate: PASS — `SOCIAL_DRY_RUN=false` strict doctor exits non-zero when live creds are absent

No Phase 2 source patch was required after verification; existing runtime, doctor, aliasing, and fallback wiring already satisfied the roadmap acceptance gate.

## Verification Commands Run

```bash
SOCIAL_DRY_RUN=true \
SOCIAL_PLATFORMS_ENABLED=twitter \
TWITTER_USERNAME=d0xeddev \
LLM_PROVIDER_ORDER=ollama \
OLLAMA_BASE_URL=http://127.0.0.1:11434 \
OLLAMA_MODEL=qwen2.5-coder:1.5b \
npm run social:doctor:strict
```

Result: PASS / `overall: ok`

```bash
for test in \
  skills/social-engine/tests/test-content-generator.ts \
  skills/social-engine/tests/test-mention-monitor.ts \
  skills/social-engine/tests/test-reply-strategy.ts \
  skills/social-engine/tests/test-scheduler.ts \
  skills/social-engine/tests/test-social-learning.ts \
  skills/social-engine/tests/test-social-runtime.ts \
  skills/social-engine/tests/test-social-strategy.ts \
  skills/social-engine/tests/test-platform-router.ts
 do
  npx tsx "$test"
done
```

Result: PASS — 74 passed, 0 failed

```bash
SOCIAL_DRY_RUN=true \
SOCIAL_PLATFORMS_ENABLED=twitter \
TWITTER_USERNAME=d0xeddev \
LLM_PROVIDER_ORDER=none \
OLLAMA_BASE_URL=http://127.0.0.1:1 \
OLLAMA_MODEL=qwen2.5-coder:1.5b \
SOCIAL_POST_INTERVAL_MINUTES=60 \
timeout 20s npm run social:start:dry
```

Result: PASS — process stayed alive until bounded timeout, produced only dry-run output.

Dry-run boot evidence:

- `Mode: DRY RUN (no real posts)`
- `twitter dependency: ready`
- `twitter write: missing`
- `twitter read: missing`
- `twitter identity: ready`
- `LLM unavailable in DRY_RUN — using deterministic fallback tweet`
- `DRY_RUN cross-post: 1/1 platforms`
- `Mention monitor disabled — Twitter read path is not fully configured or dependency is missing`

Runtime boot log digest:

```text
/tmp/d0xeddev-phase2-dryrun-boot.log
sha256: aee23bd88bdf6b6dc6fad9962c403b2323d42e38a02ab1843d47e4e2117e613a
```

## Dependency Integrity

Command:

```bash
npm ls twitter-api-v2 tsx --depth=0
```

Result:

```text
d0xeddev-workspace@1.0.0 /opt/data/D0XEDDEV
├── tsx@4.21.0
└── twitter-api-v2@1.29.0
```

Doctor dependency check also reports:

- `twitter-api-v2` declared: `^1.29.0`
- `tsx` declared: `^4.19.2`
- `package-lock.json` present
- lockfile pins both packages in acceptable ranges
- compose image mode expects runtime packages to be provided by the image

## Env Alias Readiness

Synthetic no-secret probe:

```bash
X_API_KEY=fake-api-key \
X_API_SECRET=fake-api-secret \
X_ACCESS_TOKEN=fake-access-token \
X_ACCESS_TOKEN_SECRET=fake-access-secret \
X_BEARER_TOKEN=fake-bearer \
X_USERNAME=d0xeddev \
npx tsx -e '...resolveTwitterEnv/getSocialRuntimeDiagnostics probe...'
```

Result:

- `usesLegacyAliases: true`
- `hasWrite: true`
- `hasRead: true`
- `hasIdentity: true`
- diagnostics report:
  - `writeConfigured: true`
  - `readConfigured: true`
  - `identityConfigured: true`
  - `aliases: legacy-x`

Supported canonical live vars:

```env
TWITTER_API_KEY=
TWITTER_API_SECRET=
TWITTER_ACCESS_TOKEN=
TWITTER_ACCESS_SECRET=
TWITTER_BEARER_TOKEN=
TWITTER_USERNAME=
TWITTER_USER_ID=
```

Supported `X_*` aliases:

```env
X_API_KEY=
X_API_SECRET=
X_ACCESS_TOKEN=
X_ACCESS_SECRET=
X_ACCESS_TOKEN_SECRET=
X_BEARER_TOKEN=
X_USERNAME=
X_USER_ID=
```

## Live-Mode Gate Verification

Command:

```bash
SOCIAL_DRY_RUN=false \
SOCIAL_PLATFORMS_ENABLED=twitter \
LLM_PROVIDER_ORDER=ollama \
OLLAMA_BASE_URL=http://127.0.0.1:11434 \
OLLAMA_MODEL=qwen2.5-coder:1.5b \
npm run social:doctor:strict
```

Expected result: FAIL until live credentials and approval are present.

Observed result:

- process exit: `1`
- `overall: fail`
- `twitterEnv: fail — Twitter env missing for write/read/identity`
- `llm: warn — LLM fallback is degraded; content generation may depend on a single path`
- `boot: fail — Social deploy blockers detected`
- boot blockers:
  - `Twitter write/read/identity env is missing.`
  - `LLM fallback is degraded; a single provider outage may stop content generation.`

Interpretation: live gate is working correctly. The engine refuses to claim live readiness without required X/Twitter read/write/identity env and a stronger live LLM path.

## Website / Next.js Carry-Forward Status

Previously verified in Phase 1:

- Source page updated: `app/page.tsx`
- Roadmap saved: `docs/plans/2026-05-14-agentic-social-trading-masterpiece-roadmap.md`
- Backup created: `/opt/data/backups/d0xeddev/source-roadmap-20260515T021017Z.tar.gz`
- Backup SHA-256: `07faecaf66ce08caf703106197131726f14367be31f463703433233b428a96bc`

Checks previously passed:

```bash
npx prettier --check app/page.tsx
npx tsc --noEmit --pretty false
npm run build
```

Notes:

- Production build passed from clean temp build dir `/opt/data/tmp/d0xed-build-20260515T021221Z`.
- Direct build in `/opt/data/D0XEDDEV` was previously blocked by root-owned `.env` and `.next/build/package.json`; permission cleanup remains an admin/root-context task.
- `/api/trading/stats` can return 503 when upstream x402 is unreachable; keep paper/degraded state visible until upstream is reliable.

## Launch Gate

### GO now

- Dry-run social engine boot
- Scheduled dry-run posts
- Local/synthetic env readiness checks
- Admin review of generated copy
- Next Phase 3 human-in-the-loop cockpit implementation

### NO-GO until approved

- `SOCIAL_DRY_RUN=false`
- Public autonomous posts
- Public auto-replies
- Backlog mention replies
- Any action using real X/Twitter write credentials

### Required before controlled live pilot

1. Install live X/Twitter write/read/identity env via secrets-safe path.
2. Run `SOCIAL_DRY_RUN=false npm run social:doctor:strict` and require `overall: ok`.
3. Ensure a live-grade LLM path exists, not only one local fallback:
   - preferred: local Ollama plus at least one cloud provider key, or a clearly accepted single-provider risk note.
4. Start with listener-only or single controlled post mode:
   - `SOCIAL_INITIAL_POST_ON_START=false`
   - `SOCIAL_SCHEDULER_ENABLED=false`
   - `SOCIAL_REPLY_TO_EXISTING_BACKLOG=false`
5. Obtain explicit admin approval before sending a real public post or reply.

## Recommended Next Implementation

Phase 3 — Admin Social Reply Cockpit:

- Add wallet/admin-gated reply queue view.
- Show mention, proposed reply, style tag, confidence, and risk flags.
- Add approve/reject/regenerate/mark-unsafe actions.
- Persist action receipts for the learning loop.
- Keep public pages aggregate-only; no private queue details exposed.
