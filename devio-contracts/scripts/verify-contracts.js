/**
 * verify-contracts.js
 *
 * Verifies all core Devio contracts on Basescan.
 * Reads deployed addresses from devio-contracts/deployments/<network>.json
 * (or from CLI overrides) and calls `hardhat verify:verify` for each contract.
 *
 * Usage:
 *   npx hardhat run scripts/verify-contracts.js --network base
 *   npx hardhat run scripts/verify-contracts.js --network base-sepolia
 *
 * Required env vars (in ../.env):
 *   BASESCAN_API_KEY  — Basescan API key for verification
 *
 * Optional env vars (override individual addresses):
 *   DEVIO_TOKEN_ADDRESS, DEVIO_FLYWHEEL_ADDRESS, DEVIO_GOVERNOR_ADDRESS,
 *   DEVIO_TIMELOCK_ADDRESS, DEVIO_STAKING_ADDRESS, HANDOFF_ANCHOR_ADDRESS,
 *   DEVIO_TOKEN_FACTORY_ADDRESS, DEVIO_BADGE_ADDRESS, DEVIO_LP_LOCK_ADDRESS,
 *   DEVIO_MULTISIG_VAULT_ADDRESS, DEVIO_EMERGENCY_SHUTDOWN_ADDRESS,
 *   DEVIO_EXECUTION_GUARD_ADDRESS, DEVIO_FALLBACK_HANDLER_ADDRESS,
 *   DEVIO_RISK_MANAGER_ADDRESS, DEVIO_TREASURY_MANAGER_ADDRESS
 */

import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';
const PLACEHOLDER_RE = /^<.+>$/;

/** Return true if the address looks like a real on-chain address (non-zero, non-placeholder). */
function isRealAddress(addr) {
  if (!addr || typeof addr !== 'string') return false;
  if (PLACEHOLDER_RE.test(addr)) return false;
  if (addr === ZERO_ADDRESS) return false;
  return /^0x[0-9a-fA-F]{40}$/.test(addr);
}

/** Load the deployment JSON for the given network, or return an empty contracts map. */
function loadDeployments(network) {
  const deploymentsPath = path.resolve(__dirname, '..', 'deployments', `${network}.json`);
  try {
    return require(deploymentsPath);
  } catch (_) {
    return { contracts: {} };
  }
}

/** Merge addresses: env vars take priority over deployment file, deployment file over zero. */
function resolveAddress(envVar, deploymentEntry) {
  const fromEnv = process.env[envVar] || '';
  if (isRealAddress(fromEnv)) return fromEnv;
  if (deploymentEntry && isRealAddress(deploymentEntry.address)) return deploymentEntry.address;
  return null;
}

/** Resolve constructor args from the deployment file, substituting env-resolved addresses. */
function resolveConstructorArgs(rawArgs, addressMap) {
  if (!Array.isArray(rawArgs)) return [];
  return rawArgs.map((arg) => {
    if (typeof arg === 'string') {
      // Substitute known placeholders with resolved addresses
      if (addressMap[arg]) return addressMap[arg];
      // Pass through real addresses and numeric-looking strings
      if (isRealAddress(arg) || /^\d+$/.test(arg)) return arg;
    }
    if (Array.isArray(arg)) return resolveConstructorArgs(arg, addressMap);
    return arg;
  });
}

async function main() {
  const network = hre.network.name;

  if (network === 'hardhat' || network === 'localhost') {
    console.error('❌  Use --network base or --network base-sepolia for Basescan verification.');
    process.exit(1);
  }

  if (!process.env.BASESCAN_API_KEY) {
    console.error('❌  BASESCAN_API_KEY is not set. Add it to your .env file.');
    process.exit(1);
  }

  console.log('');
  console.log('╔═══════════════════════════════════════════════════════╗');
  console.log('║       D0xedDev — Basescan Contract Verification       ║');
  console.log('╚═══════════════════════════════════════════════════════╝');
  console.log(`  Network:  ${network}`);
  console.log(`  Time:     ${new Date().toISOString()}`);
  console.log('');

  // Load deployment file for this network
  const deploymentNetworkKey = network === 'base' ? 'base-mainnet' : network;
  const deployments = loadDeployments(deploymentNetworkKey);
  const c = deployments.contracts || {};

  // ── Resolve addresses ────────────────────────────────────────────────
  const addresses = {
    DEVIO:                   resolveAddress('DEVIO_TOKEN_ADDRESS',             c.DEVIO),
    DevioFlywheel:           resolveAddress('DEVIO_FLYWHEEL_ADDRESS',          c.DevioFlywheel),
    DevioGovernor:           resolveAddress('DEVIO_GOVERNOR_ADDRESS',          c.DevioGovernor),
    DevioTimelock:           resolveAddress('DEVIO_TIMELOCK_ADDRESS',          c.DevioTimelock),
    DevioStaking:            resolveAddress('DEVIO_STAKING_ADDRESS',           c.DevioStaking),
    HandoffAnchor:           resolveAddress('HANDOFF_ANCHOR_ADDRESS',          c.HandoffAnchor),
    DevioTokenFactory:       resolveAddress('DEVIO_TOKEN_FACTORY_ADDRESS',     c.DevioTokenFactory),
    DevioBadge:              resolveAddress('DEVIO_BADGE_ADDRESS',             c.DevioBadge),
    DevioLPLock:             resolveAddress('DEVIO_LP_LOCK_ADDRESS',           c.DevioLPLock),
    DevioMultisigVault:      resolveAddress('DEVIO_MULTISIG_VAULT_ADDRESS',    c.DevioMultisigVault),
    DevioEmergencyShutdown:  resolveAddress('DEVIO_EMERGENCY_SHUTDOWN_ADDRESS',c.DevioEmergencyShutdown),
    DevioExecutionGuard:     resolveAddress('DEVIO_EXECUTION_GUARD_ADDRESS',   c.DevioExecutionGuard),
    DevioFallbackHandler:    resolveAddress('DEVIO_FALLBACK_HANDLER_ADDRESS',  c.DevioFallbackHandler),
    DevioRiskManager:        resolveAddress('DEVIO_RISK_MANAGER_ADDRESS',      c.DevioRiskManager),
    DevioTreasuryManager:    resolveAddress('DEVIO_TREASURY_MANAGER_ADDRESS',  c.DevioTreasuryManager),
  };

  // Build a reverse map of placeholder -> resolved address for constructor arg substitution
  const placeholderMap = {
    '<devioTokenAddress>':       addresses.DEVIO,
    '<timelockAddress>':         addresses.DevioTimelock,
    '<multisigVaultAddress>':    addresses.DevioMultisigVault,
  };

  // ── Define contracts to verify ───────────────────────────────────────
  // Constructor args are taken from the deployment file when available.
  // For contracts with complex/unknown args, pass an empty array and let
  // the user add them to the deployment file.
  const contracts = [
    {
      name: 'DEVIO',
      address: addresses.DEVIO,
      constructorArgs: c.DEVIO?.constructorArgs
        ? resolveConstructorArgs(c.DEVIO.constructorArgs, placeholderMap)
        : [],
    },
    {
      name: 'DevioFlywheel',
      address: addresses.DevioFlywheel,
      constructorArgs: c.DevioFlywheel?.constructorArgs
        ? resolveConstructorArgs(c.DevioFlywheel.constructorArgs, placeholderMap)
        : [],
    },
    {
      name: 'DevioGovernor',
      address: addresses.DevioGovernor,
      constructorArgs: c.DevioGovernor?.constructorArgs
        ? resolveConstructorArgs(c.DevioGovernor.constructorArgs, placeholderMap)
        : [],
    },
    {
      name: 'DevioTimelock',
      address: addresses.DevioTimelock,
      constructorArgs: c.DevioTimelock?.constructorArgs
        ? resolveConstructorArgs(c.DevioTimelock.constructorArgs, placeholderMap)
        : [],
    },
    {
      name: 'DevioStaking',
      address: addresses.DevioStaking,
      constructorArgs: c.DevioStaking?.constructorArgs
        ? resolveConstructorArgs(c.DevioStaking.constructorArgs, placeholderMap)
        : [],
    },
    {
      name: 'HandoffAnchor',
      address: addresses.HandoffAnchor,
      constructorArgs: c.HandoffAnchor?.constructorArgs
        ? resolveConstructorArgs(c.HandoffAnchor.constructorArgs, placeholderMap)
        : [],
    },
    {
      name: 'DevioTokenFactory',
      address: addresses.DevioTokenFactory,
      constructorArgs: c.DevioTokenFactory?.constructorArgs
        ? resolveConstructorArgs(c.DevioTokenFactory.constructorArgs, placeholderMap)
        : [],
    },
    {
      name: 'DevioBadge',
      address: addresses.DevioBadge,
      constructorArgs: c.DevioBadge?.constructorArgs
        ? resolveConstructorArgs(c.DevioBadge.constructorArgs, placeholderMap)
        : [],
    },
    {
      name: 'DevioLPLock',
      address: addresses.DevioLPLock,
      constructorArgs: c.DevioLPLock?.constructorArgs
        ? resolveConstructorArgs(c.DevioLPLock.constructorArgs, placeholderMap)
        : [],
    },
    {
      name: 'DevioMultisigVault',
      address: addresses.DevioMultisigVault,
      constructorArgs: c.DevioMultisigVault?.constructorArgs
        ? resolveConstructorArgs(c.DevioMultisigVault.constructorArgs, placeholderMap)
        : [],
    },
    {
      name: 'DevioEmergencyShutdown',
      address: addresses.DevioEmergencyShutdown,
      constructorArgs: c.DevioEmergencyShutdown?.constructorArgs
        ? resolveConstructorArgs(c.DevioEmergencyShutdown.constructorArgs, placeholderMap)
        : [],
    },
    {
      name: 'DevioExecutionGuard',
      address: addresses.DevioExecutionGuard,
      constructorArgs: c.DevioExecutionGuard?.constructorArgs
        ? resolveConstructorArgs(c.DevioExecutionGuard.constructorArgs, placeholderMap)
        : [],
    },
    {
      name: 'DevioFallbackHandler',
      address: addresses.DevioFallbackHandler,
      constructorArgs: c.DevioFallbackHandler?.constructorArgs
        ? resolveConstructorArgs(c.DevioFallbackHandler.constructorArgs, placeholderMap)
        : [],
    },
    {
      name: 'DevioRiskManager',
      address: addresses.DevioRiskManager,
      constructorArgs: c.DevioRiskManager?.constructorArgs
        ? resolveConstructorArgs(c.DevioRiskManager.constructorArgs, placeholderMap)
        : [],
    },
    {
      name: 'DevioTreasuryManager',
      address: addresses.DevioTreasuryManager,
      constructorArgs: c.DevioTreasuryManager?.constructorArgs
        ? resolveConstructorArgs(c.DevioTreasuryManager.constructorArgs, placeholderMap)
        : [],
    },
  ];

  // ── Verify each contract ─────────────────────────────────────────────
  const results = { verified: [], skipped: [], failed: [] };

  for (const contract of contracts) {
    const { name, address, constructorArgs } = contract;

    if (!address) {
      console.log(`  ⏭  ${name}: skipped (no address configured)`);
      results.skipped.push(name);
      continue;
    }

    console.log(`  🔍 Verifying ${name} at ${address}...`);
    // Wait between requests to avoid rate-limiting
    await new Promise((resolve) => setTimeout(resolve, 2_000));

    try {
      await hre.run('verify:verify', { address, constructorArguments: constructorArgs });
      console.log(`  ✅ ${name}: verified`);
      results.verified.push(name);
    } catch (err) {
      const msg = err.message || String(err);
      if (
        msg.includes('Already Verified') ||
        msg.includes('already verified') ||
        msg.includes('Contract source code already verified')
      ) {
        console.log(`  ✅ ${name}: already verified`);
        results.verified.push(name);
      } else {
        console.error(`  ❌ ${name}: verification failed — ${msg}`);
        results.failed.push({ name, error: msg });
      }
    }
  }

  // ── Summary ──────────────────────────────────────────────────────────
  console.log('');
  console.log('╔═══════════════════════════════════════════════════════╗');
  console.log('║                  Verification Summary                 ║');
  console.log('╚═══════════════════════════════════════════════════════╝');
  console.log(`  ✅ Verified : ${results.verified.length}  (${results.verified.join(', ') || 'none'})`);
  console.log(`  ⏭  Skipped  : ${results.skipped.length}  (${results.skipped.join(', ') || 'none'})`);
  console.log(`  ❌ Failed   : ${results.failed.length}  (${results.failed.map((f) => f.name).join(', ') || 'none'})`);
  console.log('');

  if (results.failed.length > 0) {
    console.error('Some contracts failed verification. See errors above.');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
