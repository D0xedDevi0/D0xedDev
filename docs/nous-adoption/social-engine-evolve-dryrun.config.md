# Phase 1.4 — Self-Evolution Dry-Run Config (social-engine)

**Status: VERIFIED SAFE — dry-run only, no LLM calls, no edits, no PR.**

This files documents the frozen, human-reviewable dry-run procedure for the
NousResearch/hermes-agent-self-evolution harness against D0XEDDEV's
`social-engine` skill. Created during Phase 1 of the NousResearch capability
adoption plan.

## Environment

- Isolated venv: `/opt/data/venvs/nous-evolve` (Python 3.13, uv)
- Deps installed: pytest, pyyaml, click, rich, dspy-ai (lightweight import
  check only — NO live LLM/optimizer is invoked in dry-run mode)
- Harness: `/opt/data/nous-tooling/hermes-agent-self-evolution` (cloned,
  unmodified, NOT in D0XEDDEV git tree)

## Safe invocation (the ONLY approved command for Phase 1)

```bash
cd /opt/data/nous-tooling/hermes-agent-self-evolution
PYTHONPATH=/opt/data/nous-tooling/hermes-agent-self-evolution \
  /opt/data/venvs/nous-evolve/bin/python -m evolution.skills.evolve_skill \
  --skill social-engine --hermes-repo /opt/data/D0XEDDEV --dry-run
```

`--dry-run` makes the harness:
1. discover + `load_skill()` the real SKILL.md (parse only),
2. print setup summary,
3. **return before** any dataset generation, GEPA optimization, constraint
   gating, or PR creation.

Zero network. Zero writes to D0XEDDEV. Zero git operations.

## Verification evidence

- Offline test suites (no dspy/LLM network): **29 passed** in the
  self-evolution harness (constraints 16, config-path 5, skill-module parse 8).
- Dry-run against real social-engine SKILL.md: exit 0, "DRY RUN — setup
  validated successfully." (see `audit/social-engine-dryrun.txt`).
- `git status --porcelain skills/social-engine` after dry-run: only
  pre-existing D0XEDDEV working-tree changes appear — **no dry-run-created
  modifications**. Confirmed inert.

## Baseline constraint check (read-only) on the real skill

```
[PASS] size_limit: Size OK: 3784/15000 chars
[PASS] non_empty: Artifact is non-empty
[FAIL] skill_structure: Skill missing: YAML frontmatter (---), name field, description field
```

### Finding (for Phase 2/3 decision, not a Phase 1 blocker)

D0XEDDEV's `social-engine/SKILL.md` uses a **heading-style** doc
(`# 🐦 Social Engine Skill`) with **no YAML frontmatter** (no `name:`/
`description:` keys). The self-evolution harness's `--eval-source synthetic`
path and structure constraint expect YAML frontmatter. To make the skill
*evolvable* later you would either:
- (a) add a YAML frontmatter block (`name:`, `description:`) to the skill
  without changing body behavior, or
- (b) extend the harness structure check to accept heading-style skills.

This is deferred — Phase 1 is evaluation only. No skill edits were made.

## Activation (future, human-approved only — DO NOT do during Phase 1)

1. Resolve the frontmatter finding above (skill or harness side).
2. Supply an LLM key via env (`OPENAI_API_KEY` / `OPENROUTER_API_KEY`) — never
   committed.
3. Run WITHOUT `--dry-run` but WITH `--run-tests` and a short `--iterations` in
   an isolated worktree.
4. Review every generated diff; require human approval before any merge to
   `feature/hermes-agentic-upgrades` or `main`. The harness `create_pr=True`
   default must be set `create_pr=False` until a human review gate exists.
