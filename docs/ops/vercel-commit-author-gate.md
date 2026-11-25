# Vercel deploy gate: commit author must be a linked account

**Status:** active gate, not a bug in our config. Recorded 2026-11-25 (03:20Z).

## Symptom

A push to `main` reaches GitHub, the VPS deployer picks it up and rebuilds, but
`www.d0xeddev.com` / `d0xeddev.com` / `baseddoom.com` (Vercel project `d0-xeddev`)
keep serving the previous build. Vercel leaves a commit comment on the commit:

> Vercel didn't deploy this commit to the **basednukem's projects** team.
> GitHub couldn't verify an account for commit `<sha>`. Vercel blocks this
> deployment before it can verify the account's access to the team.

Machine-readable marker in that comment: `<!-- vercel-commit-author-required -->`.

## Rule

Every commit pushed to `main` that should reach the Vercel-hosted surface must be
authored by an email that is (a) verified on a GitHub account and (b) linked to a
Vercel account with access to team `basednukem's projects`. The accepted identity
today is `D0xedDevi0 <d0xeddev@agentmail.to>`.

Commits authored with a synthesized agent identity have no GitHub account behind
them, so Vercel refuses to build **that commit** — and every later push keeps
failing while the unverified author is the one landing commits.

## Evidence (2026-11-25)

| commit | authored | Vercel |
|---|---|---|
| `1f3266b2` 2026-11-24T21:21:15Z | `D0xedDevi0 <d0xeddev@agentmail.to>` | ✅ deployed 21:21:43Z |
| `0f1a1995` 2026-11-24T23:37:41Z | `D0xedDev Agent <agent@d0xeddev.com>` | ❌ blocked 23:37:45Z |
| `01454cb1` 2026-11-25T02:12:26Z | `D0xedDev Agent <agent@d0xeddev.com>` | ❌ blocked 02:12:30Z |

`GET /repos/D0xedDevi0/D0XEDDEV-private/commits/<sha>/status` for `01454cb1`
returned `state: failure`, single context `Vercel | Deployment was blocked`.

Other identities seen in `git log origin/main` with the same failure mode:
`devio@d0xeddev.com`, `dev@d0xeddev.com`.

## Why it did not look like an outage

The VPS production path is independent: `d0xeddev-auto-deploy.timer` fetched
`01454cb1`, built, and reported `DEPLOY OK 01454cb1` at 02:23:30Z; the app
container ran healthy on image tag `01454cb1`. Only the Vercel path stalled, so
health checks and the container look fine.

## Checks

```bash
# is the current main tip actually deployed by Vercel?
curl -s -H "Authorization: Bearer $GITHUB_TOKEN" \
  https://api.github.com/repos/D0xedDevi0/D0XEDDEV-private/commits/main/status
# state: failure + context "Vercel | Deployment was blocked" -> stalled
```

```bash
# author of the tip before pushing
git log -1 --format='%h %an <%ae>'
```

## Remediation

- Commit as the linked identity (the sandbox checkout of this repo already has
  `user.email = d0xeddev@agentmail.to`). Any runtime that commits on `main` must
  set the same, or pass `-c user.email=...`.
- If a new agent identity must be used going forward, add its email to a GitHub
  account and connect that account to the Vercel team first.
- Do not "fix" this by editing Vercel settings to skip author verification.
