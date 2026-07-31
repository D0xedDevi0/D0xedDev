# Compression Baseline — Procedure & Results

Harness: `NousResearch/hermes-compression-eval` (cloned to
`/opt/data/nous-tooling/hermes-compression-eval`).

## Hermetic offline evaluation (DONE — safe)

Wire the harness to the REAL installed Hermes so it exercises the production
`ContextCompressor` surface:

```bash
cd /opt/data/nous-tooling/hermes-compression-eval
export HERMES_AGENT_ROOT=/opt/hermes
/opt/data/venvs/nous-audit/bin/python -m pytest tests/ -q
```

Result: **33 passed in 0.08s** — no network, no live LLM inference. The suite
exercises rubric scoring and report generation against the real compressor
import, which is the meaningful offline guarantee.

## Live LLM evaluation (OPERATOR-TRIGGERED ONLY — NOT RUN)

Requires an LLM key and human approval. Do NOT run during Phase 1.

1. Export a provider key (example shape; value `[REDACTED]`):
   ```bash
   export OPENAI_API_KEY=[REDACTED]      # or OPENROUTER_API_KEY=[REDACTED]
   ```
2. Run the eval entry point:
   ```bash
   cd /opt/data/nous-tooling/hermes-compression-eval
   export HERMES_AGENT_ROOT=/opt/hermes
   /opt/data/venvs/nous-audit/bin/python run_eval.py \
     --model openai/gpt-4.1-mini --dataset datasets/sample.json
   ```
3. Inspect `output/report.md` for compression ratio vs. retention.

### Guardrails for live runs
- Never commit the key. Use env only.
- Keep `--dataset` small (sample) for first runs.
- Capture `output/report.md` as evidence before any adoption decision.
- Rollback: live runs write only under the harness `output/` dir; deleting it
  has no effect on D0XEDDEV or Hermes.

## Decision input for Phase 2/3
If compression materially improves context retention at lower token cost on the
sample dataset, it can be wired into D0XEDDEV's agent loop as an opt-in
transform — gated behind a feature flag and the same human-review process used
here. Deferred to a later phase; Phase 1 is evaluation only.
