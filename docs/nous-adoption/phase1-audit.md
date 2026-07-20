# Phase 1 — Audit & Adoption Decision

**Plan:** Evaluate + adopt NousResearch/Hermes capabilities for D0XEDDEV, one
phase at a time, each gated on tests + human review.

**Scope of Phase 1 (NON-DESTRUCTIVE ONLY):**
- P1.1 Repo acquisition
- P1.2 Compression evaluation (offline, hermetic)
- P1.3 Inert Sibyl memory plugin scaffold
- P1.4 Self-evolution dry-run (no LLM, no edits)
- P1.5 Audit doc + commit tooling setup

**Hard guardrails honored:**
- No modifications to `main`, no Hermes upgrade, no `/opt/hermes` edits.
- Sibyl stays INACTIVE (two independent guards).
- No autonomous evolution, no live LLM calls, no X posts.
- All artifacts committed to `feature/hermes-agentic-upgrades` ONLY.

---

## P1.1 — Repository acquisition

Cloned (shallow) to `/opt/data/nous-tooling/`:
- `hermes-compression-eval` — context-compression harness
- `hermes-example-plugins` — plugin/provider contract reference
- `hermes-agent-self-evolution` — DSPy + GEPA skill evolver

Exit code 0. No secrets, no network creds retained.

## P1.2 — Compression evaluation

- Wired `HERMES_AGENT_ROOT=/opt/hermes` so the harness imports the REAL
  installed `ContextCompressor` (Hermes 0.18.2).
- Ran hermetic offline suite: **33 passed in 0.08s**, no network / no live LLM.
- Live LLM evaluation is documented as an explicit operator procedure (needs
  `[REDACTED]` OpenAI/OpenRouter key + human approval) — NOT run.
- See `audit/compression-baseline.md`.

## P1.3 — Inert Sibyl memory plugin

- Scaffold at `/opt/data/.hermes/plugins/sibyl/` (correct user-plugin path).
- Implements the real `agent.memory_provider.MemoryProvider` ABC
  (`name="sibyl"`, `kind=exclusive`, `hooks=[]`).
- Contract test: **6/6 pass** against the real `plugins.memory` loader —
  loadable AND dormant.
- Two independent guards: (1) `config.yaml` memory provider unchanged (built-in
  stays on); (2) `is_available()` returns `False` unless
  `D0XEDDEV_SIBYL_ENABLE=1`.
- See `plugins/sibyl/README.md`.

## P1.4 — Self-evolution dry-run

- Isolated venv `/opt/data/venvs/nous-evolve`; deps: pytest, pyyaml, click,
  rich, dspy-ai (import-check only).
- Offline harness suites: **29 passed** (constraints 16, config-path 5,
  skill-module 8).
- Dry-run against real `D0XEDDEV/skills/social-engine/SKILL.md`: exit 0,
  "DRY RUN — setup validated successfully." Zero LLM, zero edits, zero PR.
- Baseline constraint check on real skill: size OK (3,784/15,000), non-empty OK,
  `skill_structure` flag (heading-style SKILL.md, no YAML frontmatter) — a
  deferred migration note, not a Phase 1 blocker.
- See `audit/social-engine-evolve-dryrun.config.md`.

---

## Phase 1 VERDICT

| Item | Result |
|------|--------|
| Compression harness importable vs real Hermes | ✅ |
| Compression offline suite | ✅ 33/33 |
| Sibyl plugin structurally valid + inert | ✅ 6/6 |
| Self-evolution offline suites | ✅ 29/29 |
| Social-engine dry-run (inert) | ✅ |
| Hermes `/opt/hermes` untouched | ✅ |
| `config.yaml` unchanged | ✅ |
| No secrets committed | ✅ |

**Phase 1 is complete, tested, and rollback-safe.** Tooling committed to
`feature/hermes-agentic-upgrades`.

### Rollback

- All clones live under `/opt/data/nous-tooling/` (not in D0XEDDEV git tree) →
  safe to delete with no code impact.
- The Sibyl scaffold is inert; removing `/opt/data/.hermes/plugins/sibyl/`
  restores zero-plugin state. Built-in memory never changed.
- No production config was modified; `git revert` of the tooling commit on the
  feature branch fully rolls back.

---

## Phase 2 — CONDITIONAL (not started)

- P2.1 `harbor-fork` — benchmark slice on social-engine / a sample task.
- P2.2 `hermes-paperclip-adapter` — Paperclip integration + account reqs.

## Phase 3 — CONDITIONAL (not started)

- P3.1 OpenShell + agent-governance-toolkit — sandbox for genuinely untrusted
  subagents; adoption decision.
