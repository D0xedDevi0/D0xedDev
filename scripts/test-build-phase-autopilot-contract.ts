import { strict as assert } from "node:assert";
import {
  assertAutopilotPlanSafe,
  buildAutopilotLedger,
  buildPhaseAutopilotPlan,
  renderAutopilotMarkdown,
  selectNextAutopilotPhase,
  summarizeAutopilotPlan,
} from "../app/lib/build-phase-autopilot";

const plan = buildPhaseAutopilotPlan();
assert.equal(plan.generatedBy, "DEVIO_BUILD_PHASE_AUTOPILOT");
assert.equal(plan.version, 1);
assert.equal(plan.posture, "low-risk-self-drive");
assert.equal(plan.operator, "Cody / Based NUKEM");

assert.deepEqual(
  plan.phases.map((phase) => phase.id),
  [
    "metrics-feedback-loop",
    "action-coordinator-ledger",
    "human-approval-surface",
    "public-proof-refresh",
  ],
);

assertAutopilotPlanSafe(plan);

const summary = summarizeAutopilotPlan(plan);
assert.deepEqual(summary, {
  phaseCount: 4,
  selfDrive: 2,
  reviewFirst: 2,
  approvalRequired: 0,
  blockingGateCount: 20,
  escalationRuleIds: ["live-write", "admin-or-destructive", "runtime-data-stage"],
});

for (const phase of plan.phases) {
  assert.ok(phase.title.length > 8, `${phase.id} needs a useful title`);
  assert.ok(phase.objective.includes("."), `${phase.id} needs sentence objective`);
  assert.ok(phase.allowedActions.length >= 3, `${phase.id} needs explicit allowed actions`);
  assert.ok(phase.forbiddenActions.length >= 4, `${phase.id} needs forbidden actions`);
  assert.ok(phase.sourceFiles.length >= 4, `${phase.id} needs source-file scope`);
  assert.ok(
    phase.runtimeDataGlobs.includes("skills/social-engine/data/*.json"),
    `${phase.id} must protect runtime social receipts`,
  );
  assert.ok(
    phase.gates.some((gate) => gate.kind === "quality" && gate.blocksMerge),
    `${phase.id} must have a blocking quality gate`,
  );
  assert.ok(
    phase.gates.some((gate) => gate.id === "runtime-data-clean" && gate.expected === "clean_or_runtime_only"),
    `${phase.id} must prove runtime data is not staged`,
  );
  assert.ok(
    phase.gates.some((gate) => gate.id === "staged-security-scan" && gate.expected === "zero_hits"),
    `${phase.id} must require staged secret/security scan`,
  );
  assert.ok(
    phase.escalationRules.some(
      (rule) => rule.id === "live-write" && rule.requiredPhrase === "APPROVE EXECUTION",
    ),
    `${phase.id} must escalate live writes`,
  );
}

const serialized = JSON.stringify(plan);
const ledger = buildAutopilotLedger(plan);
assert.equal(ledger.generatedBy, "DEVIO_BUILD_PHASE_AUTOPILOT");
assert.equal(ledger.entries.length, 4);
assert.equal(ledger.entries[0]?.phaseId, "metrics-feedback-loop");
assert.equal(ledger.entries[0]?.status, "ready");
assert.equal(ledger.entries[0]?.escalationRequired, false);
assert.equal(ledger.entries[1]?.status, "needs_review");
assert.equal(ledger.entries[1]?.escalationRequired, true);
assert.equal(selectNextAutopilotPhase(ledger)?.phaseId, "metrics-feedback-loop");
assert.ok(
  ledger.entries.every((entry) => entry.gateReceipts.length >= 5),
  "every phase needs gate receipts",
);

const completedFirstPhase = buildAutopilotLedger(plan, {
  "metrics-feedback-loop:metrics-contract": "passed",
  "metrics-feedback-loop:admin-observability-contract": "passed",
  "metrics-feedback-loop:quality-typecheck": "passed",
  "metrics-feedback-loop:runtime-data-clean": "passed",
  "metrics-feedback-loop:staged-security-scan": "passed",
});
assert.equal(completedFirstPhase.entries[0]?.status, "complete");
assert.equal(selectNextAutopilotPhase(completedFirstPhase)?.phaseId, "public-proof-refresh");

const blockedLedger = buildAutopilotLedger(plan, {
  "public-proof-refresh:next-build": "failed",
});
assert.equal(blockedLedger.entries[3]?.status, "blocked");
assert.equal(blockedLedger.entries[3]?.escalationRequired, true);
assert.match(blockedLedger.entries[3]?.nextAction ?? "", /APPROVE EXECUTION/);

for (const forbidden of [
  "private" + "Key",
  "seed" + " phrase",
  "mne" + "monic",
  "git add .",
  "rm -rf",
  "raw private prompt",
  "assetUrl",
  "localPath",
  "adminNote",
]) {
  assert.equal(serialized.includes(forbidden), false, `${forbidden} leaked into autopilot plan`);
}

const markdown = renderAutopilotMarkdown(plan);
assert.match(markdown, /DEVIO Build Phase Autopilot/);
assert.match(markdown, /Self-drive is allowed for low-risk/);
assert.match(markdown, /APPROVE EXECUTION/);
assert.match(markdown, /metrics-feedback-loop/);
assert.match(markdown, /public-proof-refresh/);
assert.equal(markdown.includes("git add ."), false);

console.log("build phase autopilot contract checks passed");
