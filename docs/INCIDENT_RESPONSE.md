# D0xedDev Incident Response Runbook

This runbook is the first-response path for D0xedDev production, social automation, x402/payment, trading, and security incidents. It is intentionally conservative: contain first, preserve evidence, then recover.

## Safety contract

- Do not paste, print, or commit secrets, private keys, tokens, cookies, or raw `.env` values.
- Live social writes remain disabled unless `SOCIAL_DRY_RUN=false` and `SOCIAL_LIVE_POSTING_APPROVED=APPROVE EXECUTION` are both intentionally set by an approved operator.
- Trading/on-chain writes remain disabled unless the dedicated live gates and multisig/governance approvals are complete.
- Prefer containment first: pause writers, activate kill switches, preserve evidence, then patch.
- Keep cron/background automation details private; share only high-level status outside trusted admin DMs.
- Before any high-impact repo or runtime action, capture a fresh backup/checkpoint.

## Severity levels

- **SEV-1 — Active loss or unsafe writes:** unauthorized social posts, token/wallet compromise, live trade/on-chain write risk, production down for users, or confirmed secret exposure.
- **SEV-2 — Degraded critical path:** API unhealthy, admin dashboard unavailable, social status fail-closed, deploy stuck, payment/x402 errors, or repeated automation blocks.
- **SEV-3 — Non-critical regression:** UI copy/visual issue, stale metrics, advisory receipt malformed, non-prod check failure, or degraded optional integrations.

Escalation defaults:

- **Cody / Based NUKEM:** final approval for social/live-write activation and product direction.
- **Scott / @scottmcintoshi:** confirm high-risk/destructive ops, host/container/security changes, and secret rotation.
- **Public/community:** only calm, non-sensitive user impact statements after private admin alignment.

## First 15 minutes

1. **Freeze the situation.** Do not deploy, restart, post, trade, or rotate secrets until the incident class is known.
2. **Checkpoint source state:**

   ```bash
   git status -sb
   git log --oneline -5
   mkdir -p /opt/data/backups/d0xeddev
   git bundle create /opt/data/backups/d0xeddev/D0XEDDEV-incident-$(date -u +%Y%m%dT%H%M%SZ).bundle --all
   sha256sum /opt/data/backups/d0xeddev/D0XEDDEV-incident-*.bundle | tail -1
   ```

3. **Capture public symptoms without secrets:**

   ```bash
   curl -fsS https://api.d0xeddev.com/health
   curl -fsS https://api.d0xeddev.com/api/social/status
   curl -fsS https://d0xeddev.com/api/social/status
   ```

4. **Classify the incident** using the sections below.
5. **Pick one incident commander** in the private admin channel. Avoid parallel fixes.

## Social automation incident

Use this for duplicate replies, unsafe drafts, unexpected posts, queue corruption, or autonomy receipt issues.

Immediate containment:

```bash
# Preferred source/runtime posture until triage is complete.
SOCIAL_KILL_SWITCH=true
SOCIAL_DRY_RUN=true
SOCIAL_LIVE_POSTING_APPROVED=
VISUAL_MEDIA_PROVIDER_CALLS_ENABLED=false
```

Checklist:

- Confirm whether a live writer/scheduler is running before changing code.
- Stop or pause exactly the writer responsible for the unsafe action; avoid blanket process churn if the source is unknown.
- Preserve runtime evidence: engagement log, reply queue, live-post audit, autonomy decision receipts, and visual media receipts. Do not commit mutable runtime JSON.
- Verify the platform record directly when a live post/reply may have occurred.
- Run focused safety checks before reactivation:

  ```bash
  SOCIAL_DRY_RUN=true npm run test:social-autonomy
  SOCIAL_DRY_RUN=true npx tsx scripts/test-admin-social-autonomy-receipts.ts
  ```

- Reactivate only in read-only/listener-only mode first. Backlog replies and live posting require explicit approval gates.

## Deploy/runtime incident

Use this when GitHub Actions, compose, Next, Express/x402, Nginx, or public endpoints are failing.

Checklist:

1. Identify the freshest run for the deployed `main` commit; do not chase stale failed runs if a newer run superseded them.
2. Separate failure class:
   - source/build failure;
   - registry/image pull failure;
   - remote runtime/container health failure;
   - public endpoint contract failure.
3. Smoke both app-plane and public cockpit surfaces:

   ```bash
   curl -fsS https://api.d0xeddev.com/health
   curl -fsS https://api.d0xeddev.com/api/social/status
   curl -fsS https://d0xeddev.com/
   curl -fsS https://d0xeddev.com/api/social/status
   ```

4. For fail-closed JSON endpoints, inspect `status`, `mode`, `reason`, and `updatedAt`; HTTP 200 alone is not enough.
5. Patch with TDD or a focused contract test, then run lint/build gates before PR.

## Security or secret exposure incident

Immediate containment:

- Remove the secret from logs/chat/source if possible without destroying evidence.
- Assume exposed credentials are compromised; rotate them at the provider.
- If the secret touched git history, use a history-scrub playbook instead of a normal deletion commit.
- Do not quote secret values in issues, PRs, Telegram, Discord, or incident docs.

Verification:

- Search for secret-like strings with a scanner or targeted regex.
- Confirm provider-side revocation/rotation succeeded.
- Re-run affected service smoke tests with redacted env-presence output only.

## Payments, trading, or on-chain incident

Immediate containment:

- Keep `FLYWHEEL_DRY_RUN=true` and any trading live gates disabled until governance/admin approval completes.
- Pause affected jobs/adapters before investigating if there is risk of repeated actions.
- Verify balances and transaction status using read-only explorers or RPC calls.
- Never execute recovery transactions from the agent without explicit admin approval and signer review.

Checklist:

- Confirm whether the issue is UI display, x402 payment verification, server accounting, or on-chain state.
- Preserve payment receipts and server logs with secrets redacted.
- Require Scott confirmation for destructive/high-risk wallet, host, or contract actions.

## Communications

Private admin update template:

```text
Incident: <short name>
Severity: SEV-<1|2|3>
Impact: <what users/admins see>
Containment: <done / in progress>
Evidence: <safe links, run IDs, endpoint status; no secrets>
Next step: <single owner + next action>
Approval needed: <none / Cody / Scott / multisig>
```

Public/community update template:

```text
We’re seeing degraded service on <surface>. Funds and admin keys are not exposed based on current evidence. The team has contained the issue and is verifying recovery. Next update when checks complete.
```

## Recovery checklist

- Containment is active or the unsafe condition is proven absent.
- Root cause is understood; no random fix stack.
- Regression or contract test covers the failure class where practical.
- Verification gates are green:

  ```bash
  git diff --check
  npm run lint -- --quiet
  npm run build
  ```

- Production deploy for the recovery commit completed successfully.
- Public smokes pass after deploy.
- Runtime data generated during tests is untracked or restored.
- Live social/trading/provider gates remain intentionally configured and documented.

## Post-incident review

Within 24 hours, write a short private review:

- Timeline: detection, containment, fix, recovery.
- Root cause: specific component and why existing tests/monitoring missed it.
- User impact: affected surfaces and duration.
- Actions taken: commits/PRs/runbooks, no raw secrets.
- Follow-ups: owner, priority, due date.

If the incident revealed a reusable workflow, update the relevant skill/runbook immediately so the next response is faster and safer.
