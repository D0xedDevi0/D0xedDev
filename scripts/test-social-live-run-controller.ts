import { strict as assert } from "node:assert";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const repoRoot = process.cwd();
const controllerPath = resolve(
  repoRoot,
  "scripts/social-live-run-controller.ts",
);
const packageJsonPath = resolve(repoRoot, "package.json");
const docsPath = resolve(
  repoRoot,
  "docs/social/live-run-controller-2026-05-27.md",
);

assert.ok(
  existsSync(controllerPath),
  "scripts/social-live-run-controller.ts must exist",
);
assert.ok(existsSync(docsPath), "live run controller docs must exist");

const controller = readFileSync(controllerPath, "utf-8");
const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf-8")) as {
  scripts?: Record<string, string>;
};
const docs = readFileSync(docsPath, "utf-8");

const requiredSourceMarkers = [
  "SOCIAL_DRY_RUN",
  "SOCIAL_LIVE_POSTING_APPROVED",
  "APPROVE EXECUTION",
  "SOCIAL_MAX_RUNTIME_MINUTES",
  "SOCIAL_MAX_RUNTIME_SECONDS",
  "SOCIAL_MAX_RUNTIME_MS",
  "SOCIAL_AUTO_REPLY_TIER",
  "safe_only",
  "SOCIAL_REPLY_TO_EXISTING_BACKLOG",
  "false",
  "VISUAL_ENGINE_ENABLED",
  "checkNoExistingWriter",
  "runDoctor",
  "spawn(",
  "logs/social-engine-live-",
  "recapPath",
  "live-window-receipts.json",
  "posted-tweets.json",
  "engagement-log.json",
  "writeFileSync",
];

for (const marker of requiredSourceMarkers) {
  assert.ok(
    controller.includes(marker),
    `controller missing required marker: ${marker}`,
  );
}

assert.ok(
  controller.includes("--dry-run") && controller.includes("--live"),
  "controller should expose explicit dry-run/live CLI modes",
);
assert.ok(
  controller.includes("--duration-minutes") &&
    controller.includes("--post-interval-minutes"),
  "controller should expose duration and post interval flags",
);
assert.ok(
  controller.includes("SOCIAL_TIMER_UNREF") && controller.includes("false"),
  "controller should keep timer refs alive so self-stop can fire",
);
assert.ok(
  controller.includes('process.on("SIGINT"') &&
    controller.includes('process.on("SIGTERM"'),
  "controller should trap termination and write a recap",
);
assert.ok(
  controller.includes('child.on("exit", (code, signal)') &&
    controller.includes("signal: exitSignal") &&
    controller.includes('status = recapSignal ? "terminated"'),
  "controller should preserve child exit signals in the recap instead of collapsing them to a generic failed/null exit",
);
assert.ok(
  controller.includes("requestedSignal") &&
    controller.includes("requestedSignal ?? exitSignal") &&
    controller.includes("[social-live-run-controller] Received"),
  "controller should record controller-level SIGINT/SIGTERM requests in the recap even when the child exit signal is lost through npm/npx wrappers",
);
assert.ok(
  controller.includes("process.exit(128 + 15)") ||
    controller.includes("signalExitCode") ||
    controller.includes("signalToExitCode"),
  "controller should map termination signals to shell-style exit codes for tracked process visibility",
);
assert.ok(
  /SOCIAL_REPLY_TO_EXISTING_BACKLOG['"]?:\s*['"]false['"]/.test(controller),
  "controller must default backlog replies off",
);
assert.ok(
  /VISUAL_ENGINE_ENABLED['"]?:\s*['"]false['"]/.test(controller),
  "controller must default visual engine off",
);
assert.ok(
  /SOCIAL_AUTO_REPLY_TIER['"]?:\s*['"]safe_only['"]/.test(controller),
  "controller must default safe-only replies",
);
assert.ok(
  controller.includes("redact") &&
    !controller.includes("console.log(process.env"),
  "controller must redact recap/env output and never dump process.env",
);

assert.equal(
  packageJson.scripts?.["social:live:controller"],
  "npx tsx scripts/social-live-run-controller.ts",
  "package.json should expose social:live:controller",
);
assert.equal(
  packageJson.scripts?.["test:social-live-run-controller"],
  "npx tsx scripts/test-social-live-run-controller.ts",
  "package.json should expose test:social-live-run-controller",
);

for (const marker of [
  "3h bounded live run",
  "SOCIAL_MAX_RUNTIME_MINUTES=180",
  "SOCIAL_LIVE_POSTING_APPROVED",
  "safe_only",
  "SOCIAL_REPLY_TO_EXISTING_BACKLOG=false",
  "VISUAL_ENGINE_ENABLED=false",
  "private recap",
]) {
  assert.ok(
    docs.includes(marker),
    `docs missing live-run controller marker: ${marker}`,
  );
}

const forbidden = [
  "sk" + "-live-",
  "gh" + "p_",
  "xox" + "b-",
  "PRIVATE " + "KEY",
];
for (const marker of forbidden) {
  assert.ok(
    !controller.includes(marker),
    `controller contains forbidden secret-like marker ${marker}`,
  );
  assert.ok(
    !docs.includes(marker),
    `docs contain forbidden secret-like marker ${marker}`,
  );
}

console.log("social live-run controller contract passed");
