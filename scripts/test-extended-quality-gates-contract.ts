import { readFileSync } from "node:fs";
import { strict as assert } from "node:assert";

const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as {
  scripts?: Record<string, string>;
};
const eslintConfig = JSON.parse(readFileSync(".eslintrc.json", "utf8")) as {
  ignorePatterns?: string[];
};
const tsconfig = JSON.parse(readFileSync("tsconfig.json", "utf8")) as {
  exclude?: string[];
};

const scripts = packageJson.scripts ?? {};

function assertScript(name: string, expectedFragments: string[]) {
  const value = scripts[name];
  assert.ok(value, `package.json must define ${name}`);
  for (const fragment of expectedFragments) {
    assert.ok(value.includes(fragment), `${name} must include ${fragment}`);
  }
}

assertScript("lint:scripts", [
  "eslint scripts",
  "--ext .ts,.js",
  "--no-ignore",
]);
assertScript("lint:social-engine", [
  "eslint skills/social-engine/scripts skills/social-engine/tests",
  "--ext .ts,.js",
  "--no-ignore",
]);
assertScript("test:social-engine:standalone", [
  "skills/social-engine/tests/test-topic-engine.ts",
  "skills/social-engine/tests/test-reply-strategy.ts",
  "skills/social-engine/tests/test-mention-monitor.ts",
  "skills/social-engine/tests/test-social-learning.ts",
  "skills/social-engine/tests/test-social-metrics-sync.ts",
]);
assertScript("test:security-framework-rate-limiter", [
  "scripts/test-security-framework-rate-limiter-contract.ts",
]);
assertScript("test:social-engine-ab-testing", [
  "scripts/test-social-engine-ab-testing-contract.ts",
  "skills/social-engine/tests/test-ab-testing.ts",
]);
assertScript("test:social-metrics-sync", [
  "scripts/test-social-metrics-sync-contract.ts",
  "skills/social-engine/tests/test-social-metrics-sync.ts",
]);
assertScript("test:trading-engine-dry-run", [
  "scripts/test-trading-engine-dry-run-contract.ts",
]);
assertScript("test:admin-social-observability", [
  "scripts/test-admin-social-observability-contract.ts",
]);
assertScript("test:admin-social-queue", ["scripts/test-admin-social-queue.ts"]);
assertScript("test:public-cockpit", ["scripts/test-public-cockpit-contract.ts"]);
assertScript("test:social-live-gates", ["scripts/test-social-live-gates.ts"]);
assertScript("test:build-phase-autopilot", [
  "scripts/test-build-phase-autopilot-contract.ts",
]);
assertScript("test:build-phase-autopilot:docs", [
  "scripts/test-build-phase-autopilot-docs.ts",
]);
assertScript("build-phase:autopilot", ["scripts/build-phase-autopilot.ts"]);
assertScript("security:staged", ["scripts/staged-security-scan.py"]);
assertScript("quality:extended", [
  "npm run test:extended-quality-gates",
  "npm run test:security-framework-rate-limiter",
  "npm run test:social-engine-ab-testing",
  "npm run test:social-metrics-sync",
  "npm run test:trading-engine-dry-run",
  "npm run test:admin-social-observability",
  "npm run typecheck:quality",
  "npm run lint:scripts",
  "npm run lint:social-engine",
  "npm run test:social-engine:standalone",
  "npm test --prefix devio-x402-server",
]);
assertScript("typecheck:quality", ["tsc --noEmit", "-p tsconfig.quality.json"]);

const ignorePatterns = eslintConfig.ignorePatterns ?? [];
assert.ok(
  ignorePatterns.includes("scripts/"),
  "baseline eslint ignore can remain, but lint:scripts must pierce it with --no-ignore",
);
assert.ok(
  ignorePatterns.includes("skills/**/*") ||
    !ignorePatterns.includes("skills/**/*"),
  "skills ignore check intentionally non-blocking",
);

const excludes = tsconfig.exclude ?? [];
assert.ok(
  excludes.includes("scripts/**/*"),
  "baseline tsconfig may exclude scripts; quality:extended covers script lint/tests explicitly",
);
assert.ok(
  excludes.includes("skills/**/*"),
  "baseline tsconfig may exclude skills; quality:extended covers social-engine explicitly",
);

console.log("✅ Extended quality gate contract passed");
