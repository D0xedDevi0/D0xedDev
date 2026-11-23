# VPS-side ops scripts (versioned mirrors)

These files are **mirrors**, not the source of truth. The live deployer is
`/root/scripts/d0xeddev-auto-deploy.sh` on dev-vps, run by
`d0xeddev-auto-deploy.timer` (`OnUnitActiveSec` ~10 min) as
`d0xeddev-auto-deploy.service` (ExecStart). It reads nothing from this repo.

**Why it is here:** that live file is its own only copy — losing the VPS would lose the
whole deploy pipeline, and edits to it are invisible to review. This mirror exists so the
logic survives and changes are reviewable in git.

**Keep it honest:** the mirror is documentation. After editing the live file, re-copy it in
the same commit and update the hash below; drift between the two is a real failure mode
(the repo copy is never executed).

| file | live path | sha256 (mirror == live) |
|---|---|---|
| `d0xeddev-auto-deploy.sh` | `/root/scripts/d0xeddev-auto-deploy.sh` | `4bd8308c7a4f30fb441fb66ee555e3cbc503e27b24b512f7fe2498d7ba080a8c` |

Recorded state at mirroring time (2026-11-23):
- contains the recursive-copy fix: the social-data preserve copies **contents**
  (`cp -rf skills/social-engine/data/. "$BK/social-data/"`) and step 4b self-heals any
  `data/data` nesting with a WARNING + `rm -rf` (previously the tree deepened one level
  per run: 12 levels / 100,797 files / 433 MB, 64.2 s per copy, twice per run).
- contains the fail-closed **deploy-regression gate** (section 4c, added 2026-11-23):
  `npm run test:deploy-guards` runs against the freshly synced checkout right before any
  build and aborts the run on failure, leaving the running containers untouched.
- verified in production: run `12:01:21Z → 12:01:27Z` (6 s), guard fired on both sides,
  checkout advanced to `e1fd370f`, ledger intact (307 entries, 1,809 claim locks).

## Deployment state (added with the stall fix)

The deployer decides "is there anything to do?" from
`/root/deploy-preserve/last-deployed-sha`, written only after a run that really finished
(build -> compose deploy -> health -> running-image assertion). Before that marker exists it
falls back to the SHA of the image the running container is actually on.

It must not use the checkout SHA: section 3 resets the checkout to the new tip *before* the
guards and the build run, so a failure after that point used to leave `checkout == origin/main`
and every later run logged `up-to-date` while the box stayed on the old image forever. That
is exactly what happened on 2026-11-23 13:44 (a red guard froze the deployment on `1bc4e012`
while `origin/main` was `d4bffb73`), which is why the guard gate now records its own state.

To deploy a specific SHA by hand: delete the marker (or write the desired SHA into it) and
run `/root/scripts/d0xeddev-auto-deploy.sh`.
