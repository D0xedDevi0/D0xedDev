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

// The route now also consults the app plane's own dry-run state, so assert the ingredients
// of the derivation rather than one exact formatting of the expression.
const modeMatch = /const mode = [\s\S]*?;/.exec(routeSource);
assert.ok(modeMatch, "public social status must compute a mode");
const modeExpr = modeMatch ? modeMatch[0] : "";
for (const ingredient of ["twitterConnected", "dryRun"]) {
  assert.ok(modeExpr.includes(ingredient), `public social status mode must derive from ${ingredient}`);
}
for (const literal of ['"offline"', '"dry-run"', '"active"']) {
  assert.ok(routeSource.includes(literal), `public social status must be able to report ${literal}`);
}

console.log("social status env alias contract passed");
