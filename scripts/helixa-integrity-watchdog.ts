#!/usr/bin/env node

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import {
  collectHelixaIntegrity,
  diffHelixaIntegrity,
  type HelixaIntegritySnapshot,
} from "../app/lib/helixa-integrity.js";

const statePath = resolve(process.env.HELIXA_WATCHDOG_STATE ?? ".hermes/state/helixa-5219.json");

async function loadPrevious(): Promise<HelixaIntegritySnapshot | null> {
  try {
    return JSON.parse(await readFile(statePath, "utf8")) as HelixaIntegritySnapshot;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

async function save(snapshot: HelixaIntegritySnapshot): Promise<void> {
  await mkdir(dirname(statePath), { recursive: true, mode: 0o700 });
  const temporary = `${statePath}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(snapshot, null, 2)}\n`, { mode: 0o600 });
  await rename(temporary, statePath);
}

async function main(): Promise<void> {
  const current = await collectHelixaIntegrity();
  const previous = await loadPrevious();
  await save(current);
  if (!previous) {
    console.log(`Helixa watchdog baseline saved for DEVIO #5219: owner=${current.identity.ownerMatches ? "verified" : "MISMATCH"}, profile Cred=${current.profile.credScore ?? "unknown"}, directory Cred=${current.directory.credScore ?? "unknown"}, report=${current.services.report}.`);
    return;
  }
  const changes = diffHelixaIntegrity(previous, current);
  if (changes.length === 0) return;
  console.log(["Helixa DEVIO #5219 integrity changed:", ...changes.map((change) => `- ${change}`)].join("\n"));
}

main().catch((error) => {
  console.error(`Helixa watchdog failed: ${(error as Error).message}`);
  process.exitCode = 1;
});
