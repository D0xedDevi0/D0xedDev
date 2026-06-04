export type AutopilotPhaseId =
  | "metrics-feedback-loop"
  | "action-coordinator-ledger"
  | "human-approval-surface"
  | "public-proof-refresh";

export type AutopilotAutonomyLevel = "self_drive" | "review_first" | "approval_required";

export type AutopilotGateKind = "preflight" | "implementation" | "quality" | "release";

export interface AutopilotGate {
  readonly id: string;
  readonly kind: AutopilotGateKind;
  readonly command: string;
  readonly expected: "pass" | "zero_hits" | "clean_or_runtime_only";
  readonly blocksMerge: boolean;
}

export interface AutopilotEscalationRule {
  readonly id: string;
  readonly trigger: string;
  readonly requiredPhrase?: "APPROVE EXECUTION";
}

export interface AutopilotPhase {
  readonly id: AutopilotPhaseId;
  readonly title: string;
  readonly objective: string;
  readonly autonomyLevel: AutopilotAutonomyLevel;
  readonly lane: "social-framework" | "website-proof";
  readonly allowedActions: readonly string[];
  readonly forbiddenActions: readonly string[];
  readonly sourceFiles: readonly string[];
  readonly runtimeDataGlobs: readonly string[];
  readonly gates: readonly AutopilotGate[];
  readonly escalationRules: readonly AutopilotEscalationRule[];
}

export interface AutopilotPlan {
  readonly generatedBy: "DEVIO_BUILD_PHASE_AUTOPILOT";
  readonly version: 1;
  readonly posture: "low-risk-self-drive";
  readonly operator: "Cody / Based NUKEM";
  readonly phases: readonly AutopilotPhase[];
}

export type AutopilotGateStatus = "pending" | "passed" | "failed" | "blocked";

export interface AutopilotGateReceipt {
  readonly gateId: string;
  readonly status: AutopilotGateStatus;
  readonly command: string;
  readonly expected: AutopilotGate["expected"];
  readonly note: string;
}

export interface AutopilotPhaseLedgerEntry {
  readonly phaseId: AutopilotPhaseId;
  readonly title: string;
  readonly autonomyLevel: AutopilotAutonomyLevel;
  readonly status: "ready" | "blocked" | "needs_review" | "complete";
  readonly gateReceipts: readonly AutopilotGateReceipt[];
  readonly escalationRequired: boolean;
  readonly nextAction: string;
}

export interface AutopilotLedger {
  readonly generatedBy: "DEVIO_BUILD_PHASE_AUTOPILOT";
  readonly posture: "low-risk-self-drive";
  readonly entries: readonly AutopilotPhaseLedgerEntry[];
  readonly summary: ReturnType<typeof summarizeAutopilotPlan>;
}

const ESCALATION_NEXT_ACTION =
  "Pause before execution and request APPROVE EXECUTION from Cody for live/admin/destructive scope.";

const COMMON_RUNTIME_DATA_GLOBS = [
  "skills/social-engine/data/*.json",
  "logs/**",
  ".tmp/**",
] as const;

const COMMON_FORBIDDEN_ACTIONS = [
  "No live posting or replying from build-phase automation.",
  "No wallet signing, private-key handling, onchain broadcasts, payment writes, or trading actions.",
  "No secrets, local paths, raw prompts, provider URLs, admin notes, or runtime receipts in public surfaces.",
  "No staging runtime JSON/log files; source/test/package/docs files only.",
] as const;

const COMMON_ESCALATION_RULES: readonly AutopilotEscalationRule[] = [
  {
    id: "live-write",
    trigger: "Any code path would post, reply, quote, repost, upload media, or call a live social write API.",
    requiredPhrase: "APPROVE EXECUTION",
  },
  {
    id: "admin-or-destructive",
    trigger: "Any operation touches private admin records, secrets, wallet/signing configuration, destructive git history, deploy restarts, or production runtime controls.",
    requiredPhrase: "APPROVE EXECUTION",
  },
  {
    id: "runtime-data-stage",
    trigger: "A planned commit includes skills/social-engine/data, logs, generated media receipts, or other runtime artifacts.",
  },
] as const;

const SECURITY_SCAN_COMMAND = "npm run security:staged";

function gate(
  id: string,
  kind: AutopilotGateKind,
  command: string,
  expected: AutopilotGate["expected"] = "pass",
  blocksMerge = true,
): AutopilotGate {
  return { id, kind, command, expected, blocksMerge };
}

export function buildPhaseAutopilotPlan(): AutopilotPlan {
  return {
    generatedBy: "DEVIO_BUILD_PHASE_AUTOPILOT",
    version: 1,
    posture: "low-risk-self-drive",
    operator: "Cody / Based NUKEM",
    phases: [
      {
        id: "metrics-feedback-loop",
        title: "Metrics feedback loop",
        objective:
          "Sync read-only social metrics into performance memory and A/B learning without treating stale persisted metrics as fresh signal.",
        autonomyLevel: "self_drive",
        lane: "social-framework",
        allowedActions: [
          "Add pure metric reconciliation helpers and fixture-driven tests.",
          "Wire read-only metrics sync into scheduler/admin observability surfaces.",
          "Expose aggregate learning status only; keep raw runtime receipts local.",
        ],
        forbiddenActions: COMMON_FORBIDDEN_ACTIONS,
        sourceFiles: [
          "skills/social-engine/scripts/social-metrics-sync.ts",
          "skills/social-engine/scripts/scheduler.ts",
          "skills/social-engine/tests/test-social-metrics-sync.ts",
          "scripts/test-social-metrics-sync-contract.ts",
          "scripts/test-admin-social-observability-contract.ts",
          "package.json",
        ],
        runtimeDataGlobs: COMMON_RUNTIME_DATA_GLOBS,
        gates: [
          gate("metrics-contract", "quality", "npm run test:social-metrics-sync"),
          gate("admin-observability-contract", "quality", "npm run test:admin-social-observability"),
          gate("quality-typecheck", "quality", "npm run typecheck:quality"),
          gate("runtime-data-clean", "release", "git diff --cached --name-only -- skills/social-engine/data logs .tmp", "clean_or_runtime_only"),
          gate("staged-security-scan", "release", SECURITY_SCAN_COMMAND, "zero_hits"),
        ],
        escalationRules: COMMON_ESCALATION_RULES,
      },
      {
        id: "action-coordinator-ledger",
        title: "Central action coordinator + ledger",
        objective:
          "Route social actions through one advisory coordinator that dedupes intents, enforces per-lane budgets, and writes reviewable receipts before any live write path can be enabled.",
        autonomyLevel: "review_first",
        lane: "social-framework",
        allowedActions: [
          "Add pure coordinator models and deterministic tests.",
          "Create ledger receipts for proposed, skipped, duplicate, and blocked actions.",
          "Default all write-capable actions to review/dry-run mode.",
        ],
        forbiddenActions: COMMON_FORBIDDEN_ACTIONS,
        sourceFiles: [
          "skills/social-engine/scripts/action-coordinator.ts",
          "skills/social-engine/tests/test-action-coordinator.ts",
          "scripts/test-social-action-coordinator-contract.ts",
          "package.json",
        ],
        runtimeDataGlobs: COMMON_RUNTIME_DATA_GLOBS,
        gates: [
          gate("coordinator-contract", "quality", "npm run test:social-action-coordinator"),
          gate("standalone-social-pack", "quality", "npm run test:social-engine:standalone"),
          gate("quality-typecheck", "quality", "npm run typecheck:quality"),
          gate("runtime-data-clean", "release", "git diff --cached --name-only -- skills/social-engine/data logs .tmp", "clean_or_runtime_only"),
          gate("staged-security-scan", "release", SECURITY_SCAN_COMMAND, "zero_hits"),
        ],
        escalationRules: COMMON_ESCALATION_RULES,
      },
      {
        id: "human-approval-surface",
        title: "Human approval/control surface",
        objective:
          "Upgrade wallet-gated review surfaces so proposed replies/posts/actions have clear approve/reject/regenerate receipts and exact final-text checks.",
        autonomyLevel: "review_first",
        lane: "social-framework",
        allowedActions: [
          "Extend pure queue models and admin contract tests.",
          "Add exact-final-text approval checks for any future live write handoff.",
          "Render read-only admin copy that states no live write occurs from the review model itself.",
        ],
        forbiddenActions: COMMON_FORBIDDEN_ACTIONS,
        sourceFiles: [
          "app/api/admin/social/queue-model.ts",
          "app/admin/social/page.tsx",
          "scripts/test-admin-social-queue.ts",
          "scripts/test-admin-social-live-post-audit.ts",
          "package.json",
        ],
        runtimeDataGlobs: COMMON_RUNTIME_DATA_GLOBS,
        gates: [
          gate("admin-queue-contract", "quality", "npm run test:admin-social-queue"),
          gate("approval-gate-contract", "quality", "npm run test:social-live-gates"),
          gate("quality-typecheck", "quality", "npm run typecheck:quality"),
          gate("runtime-data-clean", "release", "git diff --cached --name-only -- skills/social-engine/data logs .tmp", "clean_or_runtime_only"),
          gate("staged-security-scan", "release", SECURITY_SCAN_COMMAND, "zero_hits"),
        ],
        escalationRules: COMMON_ESCALATION_RULES,
      },
      {
        id: "public-proof-refresh",
        title: "Public proof refresh",
        objective:
          "Keep D0xedDev.com public proof surfaces aligned with the latest safe-autonomy lanes using aggregate-only, deterministic cards.",
        autonomyLevel: "self_drive",
        lane: "website-proof",
        allowedActions: [
          "Add deterministic public API/page copy for aggregate proof cards.",
          "Browser-smoke changed routes in production mode when dev watchers hit OS limits.",
          "Keep all proof values sanitized and degraded-safe.",
        ],
        forbiddenActions: COMMON_FORBIDDEN_ACTIONS,
        sourceFiles: [
          "app/lib/public-status.ts",
          "app/api/social/proof/route.ts",
          "app/social/page.tsx",
          "scripts/test-public-cockpit-contract.ts",
          "package.json",
        ],
        runtimeDataGlobs: COMMON_RUNTIME_DATA_GLOBS,
        gates: [
          gate("public-contract", "quality", "npm run test:public-cockpit"),
          gate("next-build", "quality", "npm run build"),
          gate("proof-api-smoke", "release", "curl -fsS http://127.0.0.1:3140/api/social/proof"),
          gate("runtime-data-clean", "release", "git diff --cached --name-only -- skills/social-engine/data logs .tmp", "clean_or_runtime_only"),
          gate("staged-security-scan", "release", SECURITY_SCAN_COMMAND, "zero_hits"),
        ],
        escalationRules: COMMON_ESCALATION_RULES,
      },
    ],
  };
}

export function summarizeAutopilotPlan(plan: AutopilotPlan = buildPhaseAutopilotPlan()) {
  const phases = plan.phases;
  return {
    phaseCount: phases.length,
    selfDrive: phases.filter((phase) => phase.autonomyLevel === "self_drive").length,
    reviewFirst: phases.filter((phase) => phase.autonomyLevel === "review_first").length,
    approvalRequired: phases.filter((phase) => phase.autonomyLevel === "approval_required").length,
    blockingGateCount: phases.reduce(
      (total, phase) => total + phase.gates.filter((gate) => gate.blocksMerge).length,
      0,
    ),
    escalationRuleIds: Array.from(
      new Set(phases.flatMap((phase) => phase.escalationRules.map((rule) => rule.id))),
    ),
  };
}

export function assertAutopilotPlanSafe(plan: AutopilotPlan = buildPhaseAutopilotPlan()): void {
  if (plan.generatedBy !== "DEVIO_BUILD_PHASE_AUTOPILOT") {
    throw new Error("autopilot plan must use the canonical generator id");
  }
  if (plan.posture !== "low-risk-self-drive") {
    throw new Error("autopilot posture must remain low-risk self-drive");
  }
  if (plan.phases.length < 4) {
    throw new Error("autopilot plan must include the core framework phases");
  }

  for (const phase of plan.phases) {
    if (!phase.runtimeDataGlobs.includes("skills/social-engine/data/*.json")) {
      throw new Error(`${phase.id} must explicitly exclude social runtime JSON from commits`);
    }
    if (!phase.gates.some((gate) => gate.id === "staged-security-scan" && gate.expected === "zero_hits")) {
      throw new Error(`${phase.id} must include a staged security scan gate`);
    }
    if (!phase.gates.some((gate) => gate.id === "runtime-data-clean")) {
      throw new Error(`${phase.id} must include a runtime-data-clean gate`);
    }
    if (!phase.escalationRules.some((rule) => rule.id === "live-write" && rule.requiredPhrase === "APPROVE EXECUTION")) {
      throw new Error(`${phase.id} must require APPROVE EXECUTION for live writes`);
    }
    const serialized = JSON.stringify(phase);
    for (const forbidden of [
      "private" + "Key",
      "seed" + " phrase",
      "mne" + "monic",
      "SOCIAL_LIVE_POSTING_APPROVED=true",
      "git add .",
      "rm -rf",
    ]) {
      if (serialized.includes(forbidden)) {
        throw new Error(`${phase.id} contains forbidden automation string: ${forbidden}`);
      }
    }
  }
}

export function createGateReceipt(
  gate: AutopilotGate,
  status: AutopilotGateStatus = "pending",
  note?: string,
): AutopilotGateReceipt {
  const defaultNote =
    status === "passed"
      ? "Verified by the named gate command."
      : status === "failed"
        ? "Gate failed; fix before merge."
        : status === "blocked"
          ? "Gate cannot run until escalation or prerequisite is resolved."
          : "Gate queued; run before merge.";

  return {
    gateId: gate.id,
    status,
    command: gate.command,
    expected: gate.expected,
    note: note ?? defaultNote,
  };
}

export function buildAutopilotLedger(
  plan: AutopilotPlan = buildPhaseAutopilotPlan(),
  gateStatuses: Partial<Record<string, AutopilotGateStatus>> = {},
): AutopilotLedger {
  assertAutopilotPlanSafe(plan);
  return {
    generatedBy: plan.generatedBy,
    posture: plan.posture,
    summary: summarizeAutopilotPlan(plan),
    entries: plan.phases.map((phase) => {
      const gateReceipts = phase.gates.map((gate) =>
        createGateReceipt(gate, gateStatuses[`${phase.id}:${gate.id}`] ?? gateStatuses[gate.id] ?? "pending"),
      );
      const hasFailedGate = gateReceipts.some((receipt) => receipt.status === "failed");
      const hasBlockedGate = gateReceipts.some((receipt) => receipt.status === "blocked");
      const allPassed = gateReceipts.every((receipt) => receipt.status === "passed");
      const status = hasFailedGate || hasBlockedGate
        ? "blocked"
        : allPassed
          ? "complete"
          : phase.autonomyLevel === "self_drive"
            ? "ready"
            : "needs_review";
      const escalationRequired = phase.autonomyLevel !== "self_drive" || hasFailedGate || hasBlockedGate;
      return {
        phaseId: phase.id,
        title: phase.title,
        autonomyLevel: phase.autonomyLevel,
        status,
        gateReceipts,
        escalationRequired,
        nextAction: escalationRequired
          ? ESCALATION_NEXT_ACTION
          : `Run ${phase.gates[0]?.command ?? "the first gate"}, implement scoped source changes, then run all blocking gates.`,
      };
    }),
  };
}

export function selectNextAutopilotPhase(ledger: AutopilotLedger = buildAutopilotLedger()): AutopilotPhaseLedgerEntry | undefined {
  return ledger.entries.find((entry) => entry.status === "ready") ?? ledger.entries.find((entry) => entry.status === "needs_review");
}

export function renderAutopilotMarkdown(plan: AutopilotPlan = buildPhaseAutopilotPlan()): string {
  assertAutopilotPlanSafe(plan);
  const ledger = buildAutopilotLedger(plan);
  const nextPhase = selectNextAutopilotPhase(ledger);
  const lines = [
    "# DEVIO Build Phase Autopilot",
    "",
    `Generated by: ${plan.generatedBy}`,
    `Posture: ${plan.posture}`,
    `Operator: ${plan.operator}`,
    "",
    "## Safety boundary",
    "- Self-drive is allowed for low-risk source/test/docs/package work.",
    "- Live writes, admin/private operations, destructive actions, wallet/signing, deploy controls, and runtime-data staging escalate before execution.",
    "- Runtime social receipts remain local proof and must not be committed.",
    "",
    "## Next clean lane",
    nextPhase ? `- ${nextPhase.phaseId}: ${nextPhase.title} (${nextPhase.status})` : "- none: all phases complete",
    nextPhase ? `- next action: ${nextPhase.nextAction}` : "- next action: open a new phase plan",
    "",
  ];

  for (const phase of plan.phases) {
    lines.push(`## ${phase.title}`);
    lines.push(`- id: ${phase.id}`);
    lines.push(`- autonomy: ${phase.autonomyLevel}`);
    lines.push(`- lane: ${phase.lane}`);
    lines.push(`- objective: ${phase.objective}`);
    lines.push("- gates:");
    for (const gate of phase.gates) {
      lines.push(`  - ${gate.id}: ${gate.command} (${gate.expected})`);
    }
    lines.push("- escalation:");
    for (const rule of phase.escalationRules) {
      lines.push(`  - ${rule.id}: ${rule.trigger}${rule.requiredPhrase ? ` Requires: ${rule.requiredPhrase}.` : ""}`);
    }
    lines.push("");
  }

  return `${lines.join("\n").trim()}\n`;
}
