/**
 * Deploy DevioFlywheel contract to Base Mainnet or Base Sepolia.
 *
 * Usage:
 *   npx hardhat run scripts/deploy-flywheel.js --network base
 *   npx hardhat run scripts/deploy-flywheel.js --network base-sepolia
 *
 * Dry-run (simulation only, no broadcast):
 *   DRY_RUN=true npx hardhat run scripts/deploy-flywheel.js --network base
 *
 * Required env vars (set in ../.env):
 *   DEVIO_TOKEN_ADDRESS         — Deployed DEVIO ERC-20 address on target network
 *   DEVIO_WALLET_KEY            — Deployer private key
 *   ALCHEMY_API_KEY             — For RPC
 *
 * Optional env vars:
 *   BASESCAN_API_KEY            — For automatic BaseScan verification
 *   FLYWHEEL_AUTHORIZED_CALLER  — x402 server wallet (defaults to deployer)
 *   FLYWHEEL_BURN_PERCENTAGE_BPS — Basis points (default: 1000 = 10%)
 *
 * Key addresses on Base Mainnet (hardcoded defaults):
 *   Aerodrome Router:  0xcF77a3Ba9A5CA399B7c97c74d54e5b1Beb874E43
 *   Aerodrome Factory: 0x420DD381b31aEf6683db6B902084cB0FFECe40Da
 *   USDC:              0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913
 */

// Base Mainnet addresses (also used as fallbacks on testnet for convenience)
const AERODROME_ROUTER  = '0xcF77a3Ba9A5CA399B7c97c74d54e5b1Beb874E43';
const AERODROME_FACTORY = '0x420DD381b31aEf6683db6B902084cB0FFECe40Da';
const USDC_BASE         = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';

async function main() {
  const [deployer] = await ethers.getSigners();
  const network = hre.network.name;
  const isDryRun = process.env.DRY_RUN === 'true';

  // ── Resolve constructor args ──────────────────────────────────────
  const devioToken = process.env.DEVIO_TOKEN_ADDRESS;
  if (!devioToken || !/^0x[0-9a-fA-F]{40}$/.test(devioToken)) {
    throw new Error('❌ DEVIO_TOKEN_ADDRESS not set or invalid. Set a valid checksummed address in .env before deploying.');
  }

  const usdcToken         = process.env.DEVIO_USDC_ADDRESS || USDC_BASE;
  const aerodromeRouter   = AERODROME_ROUTER;
  const aerodromeFactory  = AERODROME_FACTORY;
  const burnPercentageBps = parseInt(process.env.FLYWHEEL_BURN_PERCENTAGE_BPS || '1000', 10);
  const authorizedCaller  = process.env.FLYWHEEL_AUTHORIZED_CALLER || deployer.address;

  // ── Print deployment plan ─────────────────────────────────────────
  console.log('═══════════════════════════════════════════════════════');
  console.log(`🚀 DevioFlywheel deployment${isDryRun ? ' [DRY RUN]' : ''}`);
  console.log('═══════════════════════════════════════════════════════');
  console.log(`📝 Network:            ${network}`);
  console.log(`📝 Deployer:           ${deployer.address}`);
  console.log(
    `💰 Balance:            ${ethers.formatEther(await deployer.provider.getBalance(deployer.address))} ETH`
  );
  console.log('───────────────────────────────────────────────────────');
  console.log(`🔑 DEVIO token:        ${devioToken}`);
  console.log(`🔑 USDC token:         ${usdcToken}`);
  console.log(`🔑 Aerodrome Router:   ${aerodromeRouter}`);
  console.log(`🔑 Aerodrome Factory:  ${aerodromeFactory}`);
  console.log(`🔑 Burn % (bps):       ${burnPercentageBps} (${burnPercentageBps / 100}%)`);
  console.log(`🔑 Authorised caller:  ${authorizedCaller}`);
  console.log('═══════════════════════════════════════════════════════');

  if (isDryRun) {
    console.log('\n✅ Dry-run complete. No transaction was broadcast.');
    return;
  }

  // ── Deploy ────────────────────────────────────────────────────────
  const Flywheel = await ethers.getContractFactory('DevioFlywheel');
  const flywheel = await Flywheel.deploy(
    devioToken,
    usdcToken,
    aerodromeRouter,
    aerodromeFactory,
    burnPercentageBps,
    authorizedCaller,
  );
  await flywheel.waitForDeployment();

  const flywheelAddress = await flywheel.getAddress();
  console.log(`\n✅ DevioFlywheel deployed to: ${flywheelAddress}`);

  // ── Verify on BaseScan ─────────────────────────────────────────────
  if (process.env.BASESCAN_API_KEY) {
    console.log('\n🔍 Verifying on BaseScan (waiting 10 s for indexing)...');
    await new Promise((r) => setTimeout(r, 10_000));
    try {
      await hre.run('verify:verify', {
        address: flywheelAddress,
        constructorArguments: [
          devioToken,
          usdcToken,
          aerodromeRouter,
          aerodromeFactory,
          burnPercentageBps,
          authorizedCaller,
        ],
      });
      console.log('✅ Contract verified on BaseScan.');
    } catch (verifyErr) {
      console.warn('⚠️  Verification failed (may already be verified):', verifyErr.message);
    }
  } else {
    console.log('\nℹ️  BASESCAN_API_KEY not set — skipping verification.');
    console.log(`   Manual verify:\n   npx hardhat verify --network ${network} ${flywheelAddress} \\`);
    console.log(`     "${devioToken}" "${usdcToken}" "${aerodromeRouter}" \\`);
    console.log(`     "${aerodromeFactory}" ${burnPercentageBps} "${authorizedCaller}"`);
  }

  // ── Post-deploy instructions ──────────────────────────────────────
  console.log('\n══════════════════════════════════════════════════════');
  console.log('📋 Next steps:');
  console.log('══════════════════════════════════════════════════════');
  console.log('1. Add to your .env:');
  console.log(`   DEVIO_FLYWHEEL_ADDRESS=${flywheelAddress}`);
  console.log('2. Approve the flywheel to spend USDC from your server wallet:');
  console.log('   (The flywheel.js lib handles this automatically on first burn)');
  console.log('3. Ensure TRADING_WALLET_PRIVATE_KEY in .env matches the');
  console.log(`   authorised caller: ${authorizedCaller}`);
  console.log('══════════════════════════════════════════════════════');
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
