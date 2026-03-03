/**
 * Deploy DevioStaking to Base Mainnet (or Base Sepolia for testing).
 *
 * Usage:
 *   npx hardhat run scripts/deploy-staking.js --network base
 *   npx hardhat run scripts/deploy-staking.js --network base-sepolia
 *
 * Required env vars (in ../.env):
 *   DEVIO_TOKEN_ADDRESS   — deployed $DEVIO ERC-20 address
 *   BASESCAN_API_KEY      — for contract verification
 *   DEVIO_WALLET_KEY      — deployer private key (Hardhat config)
 *
 * After deployment, add to your .env:
 *   DEVIO_STAKING_ADDRESS=0x...
 *   NEXT_PUBLIC_DEVIO_STAKING_ADDRESS=0x...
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

  console.log('🥩 Deploying DevioStaking...');
  console.log(`📝 Network:    ${network}`);
  console.log(`📝 Deployer:   ${deployer.address}`);
  console.log(`💰 Balance:    ${ethers.formatEther(await deployer.provider.getBalance(deployer.address))} ETH`);
  console.log(`🪙 DEVIO Token: ${devioToken}`);

  const DevioStaking = await ethers.getContractFactory('DevioStaking');
  const staking = await DevioStaking.deploy(devioToken);
  await staking.waitForDeployment();

  const stakingAddress = await staking.getAddress();

  console.log(`\n✅ DevioStaking deployed to: ${stakingAddress}`);

  // ── Verify on Basescan ─────────────────────────────────────────────
  if (process.env.BASESCAN_API_KEY && network !== 'hardhat' && network !== 'localhost') {
    console.log('\n🔍 Verifying on Basescan (waiting 10s for indexing)...');
    await new Promise((resolve) => setTimeout(resolve, 10_000));

    try {
      await hre.run('verify:verify', {
        address: stakingAddress,
        constructorArguments: [devioToken],
      });
      console.log('✅ Contract verified on Basescan');
    } catch (err) {
      console.warn('⚠️  Basescan verification failed (may already be verified):', err.message);
    }
  }

  // ── Summary ────────────────────────────────────────────────────────
  console.log('\n══════════════════════════════════════════════');
  console.log('🥩 DevioStaking Deployment Summary');
  console.log('══════════════════════════════════════════════');
  console.log(`Network:          ${network}`);
  console.log(`Staking Address:  ${stakingAddress}`);
  console.log(`DEVIO Token:      ${devioToken}`);
  console.log('══════════════════════════════════════════════');
  console.log('\nAdd to your .env:');
  console.log(`  DEVIO_STAKING_ADDRESS=${stakingAddress}`);
  console.log(`  NEXT_PUBLIC_DEVIO_STAKING_ADDRESS=${stakingAddress}`);
  console.log('\nVerify manually (if needed):');
  console.log(
    `  npx hardhat verify --network ${network} ${stakingAddress} ${devioToken}`
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
