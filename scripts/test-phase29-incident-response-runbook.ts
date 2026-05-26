import * as assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const runbookPath = resolve(repoRoot, "docs/INCIDENT_RESPONSE.md");
const todoPath = resolve(repoRoot, "docs/TODO.md");

async function main() {
  const runbook = await readFile(runbookPath, "utf-8");
  const todo = await readFile(todoPath, "utf-8");

  const requiredSections = [
    "# D0xedDev Incident Response Runbook",
    "## Safety contract",
    "## Severity levels",
    "## First 15 minutes",
    "## Social automation incident",
    "## Deploy/runtime incident",
    "## Security or secret exposure incident",
    "## Payments, trading, or on-chain incident",
    "## Communications",
    "## Recovery checklist",
    "## Post-incident review",
  ];

  for (const section of requiredSections) {
    assert.ok(runbook.includes(section), `missing runbook section: ${section}`);
  }

  const requiredSafetyLines = [
    "Do not paste, print, or commit secrets, private keys, tokens, cookies, or raw `.env` values.",
    "Live social writes remain disabled unless `SOCIAL_DRY_RUN=false` and `SOCIAL_LIVE_POSTING_APPROVED=APPROVE EXECUTION` are both intentionally set by an approved operator.",
    "Trading/on-chain writes remain disabled unless the dedicated live gates and multisig/governance approvals are complete.",
    "Prefer containment first: pause writers, activate kill switches, preserve evidence, then patch.",
  ];

  for (const line of requiredSafetyLines) {
    assert.ok(runbook.includes(line), `missing safety line: ${line}`);
  }

  const requiredCommands = [
    "git status -sb",
    "git bundle create",
    "sha256sum",
    "SOCIAL_KILL_SWITCH=true",
    "SOCIAL_DRY_RUN=true",
    "curl -fsS https://api.d0xeddev.com/health",
    "curl -fsS https://api.d0xeddev.com/api/social/status",
    "curl -fsS https://d0xeddev.com/api/social/status",
    "npm run test:social-autonomy",
    "npx tsx scripts/test-admin-social-autonomy-receipts.ts",
  ];

  for (const command of requiredCommands) {
    assert.ok(runbook.includes(command), `missing command/check: ${command}`);
  }

  const forbiddenSecretPatterns = [
    /BEGIN [A-Z ]*PRIVATE KEY/,
    /ghp_[A-Za-z0-9_]{20,}/,
    /github_pat_[A-Za-z0-9_]{20,}/,
    /sk-[A-Za-z0-9]{20,}/,
    /xox[baprs]-[A-Za-z0-9-]{20,}/,
    /token\s*=\s*[^<\s`]+/i,
    /password\s*=\s*[^<\s`]+/i,
  ];

  for (const pattern of forbiddenSecretPatterns) {
    assert.equal(
      pattern.test(runbook),
      false,
      `runbook appears to contain secret-like pattern: ${pattern}`,
    );
  }

  assert.match(
    todo,
    /- ✅ Create incident response runbook — `docs\/INCIDENT_RESPONSE\.md`/,
    "TODO should mark the Phase 29 incident response runbook complete",
  );

  assert.equal(
    /- ⚪ Create incident response runbook/.test(todo),
    false,
    "TODO should not leave incident response runbook unchecked",
  );

  console.log("phase29 incident response runbook contract passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
