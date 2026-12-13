/**
 * The directory must never claim a registration it cannot keep.
 *
 * On a serverless host the bundle is read-only, so the old writeStore() threw a
 * raw fs error and the route turned it into a generic 500 — or, worse, the read
 * path returned an empty store that looked like "no agents yet". These tests pin
 * the distinction down.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { AgentRegistry, RegistryStorageError } from "../lib/agent-registry.ts";

const agent = new AgentRegistry();

test("storageStatus reports what this runtime can actually do", () => {
  const status = agent.storageStatus();
  assert.ok(status === "durable" || status === "ephemeral", status);
  // A git checkout is writable, so the probe should say durable here.
  assert.equal(status, "durable");
});

test("the probe leaves no file behind", () => {
  agent.storageStatus();
  const probe = resolve(process.cwd(), "skills/openclaw-bridge/data/agents.json.probe");
  assert.equal(existsSync(probe), false, "probe file must be removed");
});

test("storage failures are typed, not generic", () => {
  const err = new RegistryStorageError("not writable");
  assert.equal(err.code, "storage_unavailable");
  assert.ok(err instanceof Error);
  assert.equal(err.name, "RegistryStorageError");
});
