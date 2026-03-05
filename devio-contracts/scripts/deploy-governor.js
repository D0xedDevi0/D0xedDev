/**
 * Deploy DevioTimelock + DevioGovernor to Base Mainnet (or Base Sepolia for testing).
 *
 * Deployment order:
 *   1. DevioTimelock  — 48-hour minimum delay, governor as proposer/canceller
 *   2. DevioGovernor  — uses DEVIO ERC20Votes token + Timelock
 *   3. Role setup     — grant governor PROPOSER + CANCELLER roles on timelock;
 *                       open EXECUTOR role (address(0)); renounce admin from deployer
 *
 * Usage:
 *   npx hardhat run scripts/deploy-governor.js --network base
 *   npx hardhat run scripts/deploy-governor.js --network base-sepolia
 *
 * Required env vars (in ../.env):
 *   DEVIO_TOKEN_ADDRESS   — deployed $DEVIO ERC-20 address (must implement ERC20Votes)
 *   BASESCAN_API_KEY      — for contract verification
 *   DEVIO_WALLET_KEY      — deployer private key (Hardhat config)
 *
 * After deployment, add to your .env:
 *   DEVIO_GOVERNOR_ADDRESS=0x...
 *   DEVIO_TIMELOCK_ADDRESS=0x...
 *   NEXT_PUBLIC_DEVIO_GOVERNOR_ADDRESS=0x...
 *   NEXT_PUBLIC_DEVIO_TIMELOCK_ADDRESS=0x...
 */

async function main() {
  const [deployer] = await ethers.getSigners();
  const network = hre.network.name;

  const devioTokenEnv = process.env.DEVIO_TOKEN_ADDRESS;
  if (!devioTokenEnv) {
    throw new Error('❌ DEVIO_TOKEN_ADDRESS not set. Add it to .env before deploying.');
  }

  let devioToken;
  try {
    devioToken = ethers.getAddress(devioTokenEnv);
  } catch (e) {
    throw new Error('❌ DEVIO_TOKEN_ADDRESS is not a valid checksummed address.');
  }

  console.log('🏛️  Deploying DevioGovernor + DevioTimelock...');
  console.log(`📝 Network:    ${network}`);
  console.log(`📝 Deployer:   ${deployer.address}`);
  console.log(`💰 Balance:    ${ethers.formatEther(await deployer.provider.getBalance(deployer.address))} ETH`);
  console.log(`🪙 DEVIO Token: ${devioToken}`);

  // ── Step 1: Deploy Timelock ────────────────────────────────────────
  const MIN_DELAY = 48 * 60 * 60; // 48 hours
  console.log('\n⏱️  Deploying DevioTimelock...');
  const DevioTimelock = await ethers.getContractFactory('DevioTimelock');
  const timelock = await DevioTimelock.deploy(
    MIN_DELAY,
    [],  // proposers: set after governor is deployed
    [],  // executors: set after governor is deployed
    deployer.address  // temporary admin — renounced at end of script
  );
  await timelock.waitForDeployment();
  const timelockAddress = await timelock.getAddress();
  console.log(`✅ DevioTimelock deployed to: ${timelockAddress}`);

  // ── Step 2: Deploy Governor ────────────────────────────────────────
  console.log('\n🏛️  Deploying DevioGovernor...');
  const DevioGovernor = await ethers.getContractFactory('DevioGovernor');
  const governor = await DevioGovernor.deploy(devioToken, timelockAddress);
  await governor.waitForDeployment();
  const governorAddress = await governor.getAddress();
  console.log(`✅ DevioGovernor deployed to: ${governorAddress}`);

  // ── Step 3: Configure Timelock roles ──────────────────────────────
  console.log('\n🔐 Configuring Timelock roles...');
  const PROPOSER_ROLE   = await timelock.PROPOSER_ROLE();
  const CANCELLER_ROLE  = await timelock.CANCELLER_ROLE();
  const EXECUTOR_ROLE   = await timelock.EXECUTOR_ROLE();
  const DEFAULT_ADMIN   = await timelock.DEFAULT_ADMIN_ROLE();

  // Governor can propose and cancel
  await timelock.grantRole(PROPOSER_ROLE, governorAddress);
  console.log('  ✅ Governor granted PROPOSER_ROLE');

  await timelock.grantRole(CANCELLER_ROLE, governorAddress);
  console.log('  ✅ Governor granted CANCELLER_ROLE');

  // Anyone can execute (address(0) is the open executor sentinel in OZ TimelockController)
  await timelock.grantRole(EXECUTOR_ROLE, ethers.ZeroAddress);
  console.log('  ✅ Open executor role granted (address(0))');

  // Renounce deployer admin — governance is now fully on-chain
  await timelock.renounceRole(DEFAULT_ADMIN, deployer.address);
  console.log('  ✅ Deployer renounced DEFAULT_ADMIN_ROLE — governance is fully on-chain');

  // ── Verify on Basescan ─────────────────────────────────────────────
  if (process.env.BASESCAN_API_KEY && network !== 'hardhat' && network !== 'localhost') {
    console.log('\n🔍 Verifying on Basescan (waiting 15s for indexing)...');
    await new Promise((resolve) => setTimeout(resolve, 15_000));

    try {
      await hre.run('verify:verify', {
        address: timelockAddress,
        constructorArguments: [MIN_DELAY, [], [], deployer.address],
      });
      console.log('  ✅ DevioTimelock verified');
    } catch (err) {
      console.warn('  ⚠️  Timelock verification failed:', err.message);
    }

    try {
      await hre.run('verify:verify', {
        address: governorAddress,
        constructorArguments: [devioToken, timelockAddress],
      });
      console.log('  ✅ DevioGovernor verified');
    } catch (err) {
      console.warn('  ⚠️  Governor verification failed:', err.message);
    }
  }

  // ── Summary ────────────────────────────────────────────────────────
  console.log('\n══════════════════════════════════════════════');
  console.log('🏛️  DevioGovernor Deployment Summary');
  console.log('══════════════════════════════════════════════');
  console.log(`Network:           ${network}`);
  console.log(`Governor Address:  ${governorAddress}`);
  console.log(`Timelock Address:  ${timelockAddress}`);
  console.log(`DEVIO Token:       ${devioToken}`);
  console.log(`Timelock Delay:    48 hours`);
  console.log(`Voting Delay:      1 block (~2s on Base L2)`);
  console.log(`Voting Period:     50,400 blocks (~7 days)`);
  console.log(`Proposal Threshold: 100,000 DEVIO`);
  console.log(`Quorum:            4% of total supply`);
  console.log('══════════════════════════════════════════════');
  console.log('\nAdd to your .env:');
  console.log(`  DEVIO_GOVERNOR_ADDRESS=${governorAddress}`);
  console.log(`  DEVIO_TIMELOCK_ADDRESS=${timelockAddress}`);
  console.log(`  NEXT_PUBLIC_DEVIO_GOVERNOR_ADDRESS=${governorAddress}`);
  console.log(`  NEXT_PUBLIC_DEVIO_TIMELOCK_ADDRESS=${timelockAddress}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
