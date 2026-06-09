/**
 * verify-contracts.ts — verify all core Devio contracts on Basescan (Hardhat 3).
 *
 * Reads deployed addresses from devio-contracts/deployments/<network>.json (or
 * from env overrides) and runs `npx hardhat verify` for each contract.
 *
 * Hardhat 3 removed the global `hre`/programmatic `hre.run('verify:verify')`, so
 * this script shells out to the `hardhat verify` CLI per contract. Constructor
 * args are written to a temporary CJS module and passed via `--constructor-args`
 * so array/struct args verify correctly (positional CLI args can't express them).
 *
 * Run (network defaults to `base`):
 *   cd devio-contracts && npx tsx scripts/verify-contracts.ts
 *   cd devio-contracts && DEPLOY_NETWORK=base-sepolia npx tsx scripts/verify-contracts.ts
 *
 * Required env: BASESCAN_API_KEY. Optional per-contract address overrides — see
 * the resolve table below.
 *
 * ⚠️ Review-validated only — it talks to Basescan and cannot be exercised by CI.
 */
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
const PLACEHOLDER_RE = /^<.+>$/;
/** Milliseconds to wait between consecutive `hardhat verify` invocations (avoids Basescan rate limits). */
const VERIFY_DELAY_MS = Number(process.env.VERIFY_DELAY_MS ?? 2000);

function sleep(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

type DeploymentEntry = { address?: string; constructorArgs?: unknown[] };
type Deployments = { contracts?: Record<string, DeploymentEntry> };

function isRealAddress(addr: unknown): addr is string {
  if (!addr || typeof addr !== "string") return false;
  if (PLACEHOLDER_RE.test(addr)) return false;
  if (addr === ZERO_ADDRESS) return false;
  return /^0x[0-9a-fA-F]{40}$/.test(addr);
}

function loadDeployments(network: string): Deployments {
  const deploymentsPath = path.resolve(__dirname, "..", "deployments", `${network}.json`);
  try {
    return require(deploymentsPath) as Deployments;
  } catch {
    return { contracts: {} };
  }
}

function resolveAddress(envVar: string, deploymentEntry?: DeploymentEntry): string | null {
  const fromEnv = process.env[envVar] || "";
  if (isRealAddress(fromEnv)) return fromEnv;
  if (deploymentEntry && isRealAddress(deploymentEntry.address)) {
    return deploymentEntry.address as string;
  }
  return null;
}

function resolveConstructorArgs(rawArgs: unknown, addressMap: Record<string, string | null>): unknown[] {
  if (!Array.isArray(rawArgs)) return [];
  return rawArgs.map((arg) => {
    if (typeof arg === "string") {
      if (addressMap[arg]) return addressMap[arg];
      if (isRealAddress(arg) || /^\d+$/.test(arg)) return arg;
    }
    if (Array.isArray(arg)) return resolveConstructorArgs(arg, addressMap);
    return arg;
  });
}

/** Run `hardhat verify` for one contract; returns "verified" | "already" | "failed". */
function verifyContract(
  network: string,
  address: string,
  constructorArgs: unknown[],
  tmpDir: string,
): "verified" | "already" | "failed" {
  const args = ["hardhat", "verify", "--network", network];
  if (constructorArgs.length > 0) {
    const argsFile = path.join(tmpDir, `args-${address}.cjs`);
    writeFileSync(argsFile, `module.exports = ${JSON.stringify(constructorArgs)};\n`);
    args.push("--constructor-args", argsFile);
  }
  args.push(address);

  const res = spawnSync("npx", args, { encoding: "utf-8" });
  const out = `${res.stdout || ""}${res.stderr || ""}`;
  if (/already verified|Already Verified|already been verified/i.test(out)) return "already";
  if (res.status === 0) return "verified";
  console.error(out.trim());
  return "failed";
}

function main(): void {
  const network = process.env.DEPLOY_NETWORK || "base";

  if (network === "hardhat" || network === "localhost") {
    console.error("❌  Use DEPLOY_NETWORK=base or base-sepolia for Basescan verification.");
    process.exit(1);
  }
  if (!process.env.BASESCAN_API_KEY) {
    console.error("❌  BASESCAN_API_KEY is not set. Add it to your .env file.");
    process.exit(1);
  }

  console.log("\n╔═══════════════════════════════════════════════════════╗");
  console.log("║       D0xedDev — Basescan Contract Verification       ║");
  console.log("╚═══════════════════════════════════════════════════════╝");
  console.log(`  Network:  ${network}`);
  console.log(`  Time:     ${new Date().toISOString()}\n`);

  const deploymentNetworkKey = network === "base" ? "base-mainnet" : network;
  const deployments = loadDeployments(deploymentNetworkKey);
  const c = deployments.contracts || {};

  const addresses: Record<string, string | null> = {
    DEVIO: resolveAddress("DEVIO_TOKEN_ADDRESS", c.DEVIO),
    DevioFlywheel: resolveAddress("DEVIO_FLYWHEEL_ADDRESS", c.DevioFlywheel),
    DevioGovernor: resolveAddress("DEVIO_GOVERNOR_ADDRESS", c.DevioGovernor),
    DevioTimelock: resolveAddress("DEVIO_TIMELOCK_ADDRESS", c.DevioTimelock),
    DevioStaking: resolveAddress("DEVIO_STAKING_ADDRESS", c.DevioStaking),
    HandoffAnchor: resolveAddress("HANDOFF_ANCHOR_ADDRESS", c.HandoffAnchor),
    DevioTokenFactory: resolveAddress("DEVIO_TOKEN_FACTORY_ADDRESS", c.DevioTokenFactory),
    DevioBadge: resolveAddress("DEVIO_BADGE_ADDRESS", c.DevioBadge),
    DevioLPLock: resolveAddress("DEVIO_LP_LOCK_ADDRESS", c.DevioLPLock),
    DevioMultisigVault: resolveAddress("DEVIO_MULTISIG_VAULT_ADDRESS", c.DevioMultisigVault),
    DevioEmergencyShutdown: resolveAddress("DEVIO_EMERGENCY_SHUTDOWN_ADDRESS", c.DevioEmergencyShutdown),
    DevioExecutionGuard: resolveAddress("DEVIO_EXECUTION_GUARD_ADDRESS", c.DevioExecutionGuard),
    DevioFallbackHandler: resolveAddress("DEVIO_FALLBACK_HANDLER_ADDRESS", c.DevioFallbackHandler),
    DevioRiskManager: resolveAddress("DEVIO_RISK_MANAGER_ADDRESS", c.DevioRiskManager),
    DevioTreasuryManager: resolveAddress("DEVIO_TREASURY_MANAGER_ADDRESS", c.DevioTreasuryManager),
  };

  const placeholderMap: Record<string, string | null> = {
    "<devioTokenAddress>": addresses.DEVIO,
    "<timelockAddress>": addresses.DevioTimelock,
    "<multisigVaultAddress>": addresses.DevioMultisigVault,
  };

  const contracts = Object.keys(addresses).map((name) => ({
    name,
    address: addresses[name],
    constructorArgs: c[name]?.constructorArgs
      ? resolveConstructorArgs(c[name]!.constructorArgs, placeholderMap)
      : [],
  }));

  const tmpDir = mkdtempSync(path.join(os.tmpdir(), "devio-verify-"));
  const results = { verified: [] as string[], skipped: [] as string[], failed: [] as string[] };

  try {
    let first = true;
    for (const { name, address, constructorArgs } of contracts) {
      if (!address) {
        console.log(`  ⏭  ${name}: skipped (no address configured)`);
        results.skipped.push(name);
        continue;
      }
      if (!first && VERIFY_DELAY_MS > 0) {
        sleep(VERIFY_DELAY_MS);
      }
      first = false;
      console.log(`  🔍 Verifying ${name} at ${address}...`);
      const outcome = verifyContract(network, address, constructorArgs, tmpDir);
      if (outcome === "failed") {
        console.error(`  ❌ ${name}: verification failed`);
        results.failed.push(name);
      } else {
        console.log(`  ✅ ${name}: ${outcome}`);
        results.verified.push(name);
      }
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log("\n╔═══════════════════════════════════════════════════════╗");
  console.log("║                  Verification Summary                 ║");
  console.log("╚═══════════════════════════════════════════════════════╝");
  console.log(`  ✅ Verified : ${results.verified.length}  (${results.verified.join(", ") || "none"})`);
  console.log(`  ⏭  Skipped  : ${results.skipped.length}  (${results.skipped.join(", ") || "none"})`);
  console.log(`  ❌ Failed   : ${results.failed.length}  (${results.failed.join(", ") || "none"})\n`);

  if (results.failed.length > 0) {
    console.error("Some contracts failed verification. See errors above.");
    process.exit(1);
  }
}

main();
