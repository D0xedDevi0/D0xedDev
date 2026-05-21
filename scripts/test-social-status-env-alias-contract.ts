import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const routePath = join(repoRoot, "app/api/social/status/route.ts");
const routeSource = readFileSync(routePath, "utf8");

const requiredCanonicalVars = [
  "TWITTER_API_KEY",
  "TWITTER_API_SECRET",
  "TWITTER_ACCESS_TOKEN",
  "TWITTER_ACCESS_SECRET",
];
const requiredAliasVars = [
  "X_API_KEY",
  "X_API_SECRET",
  "X_ACCESS_TOKEN",
  "X_ACCESS_SECRET",
];

for (const envName of [...requiredCanonicalVars, ...requiredAliasVars]) {
  assert.ok(
    routeSource.includes(`process.env.${envName}`),
    `/api/social/status must inspect ${envName} without printing secret values`,
  );
}

const canonicalCheckIndex = routeSource.indexOf("process.env.TWITTER_API_KEY");
const aliasCheckIndex = routeSource.indexOf("process.env.X_API_KEY");
assert.ok(canonicalCheckIndex >= 0 && aliasCheckIndex >= 0);
assert.ok(
  canonicalCheckIndex < aliasCheckIndex,
  "public social status should prefer canonical TWITTER_* env while accepting X_* aliases",
);

assert.ok(
  routeSource.includes('const mode = !twitterConnected ? "offline" : dryRun ? "dry-run" : "active";'),
  "public social status mode should still be derived from credential readiness plus SOCIAL_DRY_RUN",
);

console.log("social status env alias contract passed");
