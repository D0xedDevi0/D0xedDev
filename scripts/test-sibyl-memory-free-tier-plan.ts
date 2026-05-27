import { strict as assert } from "node:assert";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const repoRoot = process.cwd();
const docPath = resolve(
  repoRoot,
  "docs/ops/sibyl-memory-free-tier-eval-2026-05-27.md",
);
const configPath = resolve(
  repoRoot,
  "docs/ops/sibyl-memory-hermes-config.example.yaml",
);

assert.ok(existsSync(docPath), "Sibyl Memory eval doc must exist");
assert.ok(
  existsSync(configPath),
  "Sibyl Memory Hermes config example must exist",
);

const doc = readFileSync(docPath, "utf-8");
const config = readFileSync(configPath, "utf-8");

for (const marker of [
  "Sibyl Memory",
  "https://github.com/Sibyl-Labs/Sibyl-Memory",
  "https://x.com/sibylcap",
  "free tier",
  "2 MB local soft cap",
  "local-first",
  "SQLite",
  "FTS5",
  "sibyl-memory-hermes",
  "sibyl-memory-cli",
  "sibyl init",
  "sibyl-memory-hermes install-plugin",
  "memory:",
  "provider: sibyl",
  "rollback",
  "backup",
  "no secrets",
]) {
  assert.ok(doc.includes(marker), `Sibyl eval doc missing marker: ${marker}`);
}

for (const marker of [
  "memory:",
  "provider: sibyl",
  "plugins:",
  "sibyl:",
  "db_path:",
  "/opt/data/sibyl-memory/memory.db",
]) {
  assert.ok(
    config.includes(marker),
    `Sibyl config example missing marker: ${marker}`,
  );
}

const forbidden = [
  "session" + "_token:",
  "api" + "_key:",
  "private" + "_key:",
  "APPROVE " + "EXECUTION",
];
for (const forbiddenMarker of forbidden) {
  assert.ok(
    !doc.includes(forbiddenMarker),
    `Sibyl doc must not include secret marker ${forbiddenMarker}`,
  );
  assert.ok(
    !config.includes(forbiddenMarker),
    `Sibyl config must not include secret marker ${forbiddenMarker}`,
  );
}

console.log("sibyl memory free-tier eval contract passed");
