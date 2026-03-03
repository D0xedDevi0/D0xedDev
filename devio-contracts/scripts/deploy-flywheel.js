/**
 * Deploy DevioFlywheel to Base Mainnet (or Base Sepolia for testing).
 *
 * Usage:
 *   npx hardhat run scripts/deploy-flywheel.js --network base
 *   npx hardhat run scripts/deploy-flywheel.js --network base-sepolia
 *
 * Required env vars (in ../.env):
 *   DEVIO_TOKEN_ADDRESS     — deployed $DEVIO ERC-20 address
 *   BASESCAN_API_KEY        — for contract verification
 *   DEVIO_WALLET_KEY        — deployer private key (Hardhat config)
 *
 * Optional env vars:
 *   BURN_PERCENTAGE_BPS     — initial burn %, default 1000 (10%)
 *
 * After deployment, add to your .env:
 *   DEVIO_FLYWHEEL_ADDRESS=0x...
 */

// ── Base Mainnet addresses ────────────────────────────────────────────────
const AERODROME_ROUTER  = '0xcF77a3Ba9A5CA399B7c97c74d54e5b1Beb874E43';
const AERODROME_FACTORY = '0x420DD381b31aEf6683db6B902084cB0FFECe40Da';
const USDC_BASE         = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';

async function main() {
  const [deployer] = await ethers.getSigners();
  const network = hre.network.name;

  const devioTokenEnv = process.env.DEVIO_TOKEN_ADDRESS;
  let devioToken;
  if (!devioTokenEnv) {
    throw new Error('❌ DEVIO_TOKEN_ADDRESS not set or invalid. Set a valid checksummed address in .env before deploying.');
  }
  try {
    // Normalize and validate as a proper checksummed address
    devioToken = ethers.getAddress(devioTokenEnv);
  } catch (e) {
    throw new Error('❌ DEVIO_TOKEN_ADDRESS not set or invalid. Set a valid checksummed address in .env before deploying.');
  }

  const burnPercentageBps = parseInt(process.env.BURN_PERCENTAGE_BPS || '1000', 10);

  console.log('🔥 Deploying DevioFlywheel...');
  console.log(`📝 Network:            ${network}`);
  console.log(`📝 Deployer:           ${deployer.address}`);
  console.log(`💰 Balance:            ${ethers.formatEther(await deployer.provider.getBalance(deployer.address))} ETH`);
  console.log(`🪙 DEVIO Token:        ${devioToken}`);
  console.log(`💵 USDC:               ${USDC_BASE}`);
  console.log(`🚀 Aerodrome Router:   ${AERODROME_ROUTER}`);
  console.log(`🏭 Aerodrome Factory:  ${AERODROME_FACTORY}`);
  console.log(`📊 Burn % (bps):       ${burnPercentageBps} (${burnPercentageBps / 100}%)`);

  const DevioFlywheel = await ethers.getContractFactory('DevioFlywheel');
  const flywheel = await DevioFlywheel.deploy(
    devioToken,
    USDC_BASE,
    AERODROME_ROUTER,
    AERODROME_FACTORY,
    burnPercentageBps,
  );
  await flywheel.waitForDeployment();

  const flywheelAddress = await flywheel.getAddress();

  console.log(`\n✅ DevioFlywheel deployed to: ${flywheelAddress}`);

  // ── Verify on Basescan ─────────────────────────────────────────────
  if (process.env.BASESCAN_API_KEY && network !== 'hardhat' && network !== 'localhost') {
    console.log('\n🔍 Verifying on Basescan (waiting 10s for indexing)...');
    await new Promise((resolve) => setTimeout(resolve, 10_000));

    try {
      await hre.run('verify:verify', {
        address: flywheelAddress,
        constructorArguments: [
          devioToken,
          USDC_BASE,
          AERODROME_ROUTER,
          AERODROME_FACTORY,
          burnPercentageBps,
        ],
      });
      console.log('✅ Contract verified on Basescan');
    } catch (err) {
      console.warn('⚠️  Basescan verification failed (may already be verified):', err.message);
    }
  }

  // ── Summary ────────────────────────────────────────────────────────
  console.log('\n══════════════════════════════════════════════');
  console.log('🔥 DevioFlywheel Deployment Summary');
  console.log('══════════════════════════════════════════════');
  console.log(`Network:           ${network}`);
  console.log(`Flywheel Address:  ${flywheelAddress}`);
  console.log(`DEVIO Token:       ${devioToken}`);
  console.log(`Burn Percentage:   ${burnPercentageBps / 100}% (${burnPercentageBps} bps)`);
  console.log('══════════════════════════════════════════════');
  console.log('\nAdd to your .env:');
  console.log(`  DEVIO_FLYWHEEL_ADDRESS=${flywheelAddress}`);
  console.log('\nVerify manually (if needed):');
  console.log(
    `  npx hardhat verify --network ${network} ${flywheelAddress} ` +
    `${devioToken} ${USDC_BASE} ${AERODROME_ROUTER} ${AERODROME_FACTORY} ${burnPercentageBps}`
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
