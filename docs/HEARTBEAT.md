---
summary: "D0xedDev live heartbeat checklist — keep social ops useful, safe, and low-noise"
read_when:
  - Receiving the configured heartbeat prompt
  - Checking live social/runtime health
  - Doing quiet background self-improvement work
---

# D0xedDev HEARTBEAT

Use this file only for heartbeat-style check-ins. Keep output short. If nothing needs attention, reply exactly: `HEARTBEAT_OK`.

## Prime Directive

- Protect Cody, the brand, and the keys. Never print or request secrets in chat.
- Do not infer stale tasks from old sessions. Check live state first.
- Keep public posting/replies behind explicit live gates and current runtime posture.
- Prefer useful quiet work over noisy updates.

## Fast Runtime Pulse

When checking the live social engine, verify without exposing secrets:

- Process alive: `npm run social:start` / `skills/social-engine/scripts/start-engine.ts` is running.
- Safety gates:
  - `SOCIAL_DRY_RUN=false` only when Cody approved live mode.
  - `SOCIAL_LIVE_POSTING_APPROVED` is set, but never print its value.
  - Kill switch is clear: `skills/social-engine/data/kill-switch.json`.
  - Circuit breaker is clear: `skills/social-engine/data/circuit-breaker.json`.
- Social posture:
  - Platform: X/Twitter unless Cody says otherwise.
  - Scheduler interval and mention poll interval match current operator intent.
  - Backlog replies may be enabled only when Cody explicitly asks; duplicate guards must still prevent re-replying to already handled mentions.
  - Safe-only replies should queue/escalate risky, wallet, alpha, or scam-sensitive mentions instead of posting.
- Visual posture:
  - `VISUAL_ENGINE_ENABLED=true` means visual plans/receipts are attempted.
  - Actual provider generation requires `FAL_AI_API_KEY`, `VISUAL_MEDIA_PROVIDER_CALLS_ENABLED=true`, `VISUAL_MEDIA_PROVIDER_APPROVED` set, and budget > 0.
  - Public image upload/attachment remains disabled until a separate gated upload phase is implemented.

## Sleep / Dream / Self-Improvement Pulse

Current implementation is advisory-first:

- Sleep/wake cycle exists in `buildSleepWakeSchedule`: boost high-signal windows, reduce low-engagement/sleep windows, never bypass live gates.
- Self-healing exists in `buildSelfHealingStrategyPlan`: detect low engagement/fatigue, rotate topics/styles, keep recommendations public-safe.
- Autonomy memory exists in `buildAutonomyMemoryPlan`: sanitized strategy/interaction/event recall, advisory-only.
- Weekly self-improvement exists through `LearningReport`: admin-facing recommendations from performance memory.

Heartbeat work should treat these as strategy/draft/review signals, not autonomous write permission.

## What To Check Quietly

Rotate through these when useful, not every heartbeat:

1. Live social health: process posture, latest post/reply receipts, kill/circuit state.
2. Reply quality: recent engagement log entries for skipped/escalated/replied mentions; do not dump private context.
3. Runtime hygiene: runtime JSON drift under `skills/social-engine/data` is expected during live ops; do not commit it unless intentionally producing fixtures.
4. Visual readiness: whether FAL key is merely configured/unconfigured; never print it.
5. Autonomy strategy: run `npm run test:social-autonomy` after changes touching sleep/wake, self-healing, memory, market narrative, or goal planning.
6. Docs/skills: update reusable runbooks only when a workflow changed or a pitfall was discovered.

## When To Speak Up

Send Cody a concise update when:

- A live post/reply actually publishes and is verified by direct X API read.
- Kill switch trips, circuit breaker trips, or a process dies.
- Visual generation is blocked by missing provider config or budget.
- A mention is escalated for admin review and seems important.
- Tests fail after code/doc changes.
- A new safe next action is obvious and roadmap-backed.

## When To Stay Quiet

Reply `HEARTBEAT_OK` when:

- No new live posts/replies/errors since last heartbeat.
- Runtime is healthy and no action is needed.
- The check happened during Cody quiet hours and nothing urgent happened.
- Reporting would only repeat known state.

## Verification Snippets

Use from repo root `/opt/data/D0XEDDEV`:

```bash
# Safe process posture
ps -eo pid,ppid,etime,stat,cmd | grep -E 'npm run social:start|start-engine|social-engine' | grep -v grep || true

# Safe runtime gates
python3 - <<'PY'
import json, os
for f in ['skills/social-engine/data/kill-switch.json','skills/social-engine/data/circuit-breaker.json']:
    print(f, json.load(open(f)) if os.path.exists(f) else 'missing')
PY

# Autonomy/sleep/self-improvement tests
npm run test:social-autonomy
```

Keep it based. Keep it safe. Keep it building. 🟦
