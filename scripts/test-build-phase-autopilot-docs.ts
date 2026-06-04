import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { buildPhaseAutopilotPlan } from "../app/lib/build-phase-autopilot";

const docPath = "docs/operations/build-phase-autopilot.md";
const docs = readFileSync(docPath, "utf8");
const plan = buildPhaseAutopilotPlan();

assert.match(docs, /^# DEVIO Build Phase Autopilot/m, "docs must have the canonical title");
assert.ok(docs.includes("npm run build-phase:autopilot"), "docs must show the autopilot preview command");
assert.ok(docs.includes("npm run test:build-phase-autopilot"), "docs must show the autopilot contract command");
assert.ok(docs.includes("npm run security:staged"), "docs must show the staged security scan command");
assert.ok(docs.includes("git diff --cached --name-only -- skills/social-engine/data logs .tmp"), "docs must show runtime-data staged proof");
assert.ok(docs.includes("APPROVE EXECUTION"), "docs must preserve the explicit escalation phrase");
assert.ok(docs.includes("Never stage runtime receipts"), "docs must preserve runtime-data hygiene guidance");

for (const phase of plan.phases) {
  assert.ok(docs.includes(phase.id), `docs must mention phase id ${phase.id}`);
  assert.ok(docs.includes(phase.title), `docs must mention phase title ${phase.title}`);
  assert.ok(docs.includes(`\`${phase.autonomyLevel}\``), `docs must mention autonomy level ${phase.autonomyLevel}`);
}

for (const ruleId of ["live-write", "admin-or-destructive", "runtime-data-stage"]) {
  assert.ok(
    plan.phases.every((phase) => phase.escalationRules.some((rule) => rule.id === ruleId)),
    `every phase must keep escalation rule ${ruleId}`,
  );
}

console.log("build phase autopilot docs contract passed");
