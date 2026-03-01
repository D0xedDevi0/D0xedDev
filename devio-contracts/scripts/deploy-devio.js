/**
 * Deploy DEVIO ERC-20 token to Base Mainnet (or Base Sepolia for testing).
 *
 * Usage:
 *   npx hardhat run scripts/deploy-devio.js --network base
 *   npx hardhat run scripts/deploy-devio.js --network base-sepolia
 *
 * Configuration:
 *   Set FOUNDER_WALLET in the script below before deploying to mainnet.
 *   For testnet runs the deployer address is used as a convenience.
 *
 * After deployment, add the token address to your .env:
 *   DEVIO_TOKEN_ADDRESS=0x...
 *
 * Verify on Basescan:
 *   npx hardhat verify --network base <TOKEN_ADDRESS> <OWNER_ADDRESS>
 */

// ── Configure these addresses before deploying to mainnet ─────────────────
// Set to a hardware-wallet / multisig address, NOT the hot deployer wallet.
const FOUNDER_WALLET = process.env.FOUNDER_WALLET || '';
const CORE_DEV_WALLET = process.env.CORE_DEV_WALLET || '';
const ADVISOR_WALLET = process.env.ADVISOR_WALLET || '';

async function main() {
  const [deployer] = await ethers.getSigners();
  const network = hre.network.name;

  console.log('🚀 Deploying $DEVIO token...');
  console.log(`📝 Network:  ${network}`);
  console.log(`📝 Deployer: ${deployer.address}`);
  console.log(
    `💰 Balance:  ${ethers.formatEther(await deployer.provider.getBalance(deployer.address))} ETH`
  );

  // On mainnet, require explicit wallet configuration to avoid using a hot wallet.
  if (network === 'base') {
    if (!FOUNDER_WALLET || FOUNDER_WALLET === '') {
      throw new Error(
        '❌ FOUNDER_WALLET not set. Set env var or edit the script before mainnet deployment.'
      );
    }
  }

  // Fall back to deployer address on testnets for convenience.
  const founderWallet = FOUNDER_WALLET || deployer.address;
  const coreDevWallet = CORE_DEV_WALLET || deployer.address;
  const advisorWallet = ADVISOR_WALLET || deployer.address;

  const DEVIO = await ethers.getContractFactory('DEVIO');
  const devio = await DEVIO.deploy(deployer.address);
  await devio.waitForDeployment();

  const tokenAddress = await devio.getAddress();
  console.log(`\n✅ $DEVIO deployed to: ${tokenAddress}`);
  console.log(`📊 Total supply: ${ethers.formatEther(await devio.totalSupply())} DEVIO`);

  // ── Vesting schedules ──────────────────────────────────────────────
  // NOTE: Month approximation uses 30-day months (2592000 seconds each), which is
  //       standard for DeFi vesting and matches the DEVIO.sol contract behaviour.
  //       Over a 4-year schedule the maximum drift is ~4 days. See docs/TOKENOMICS.md.

  console.log('\n📅 Creating vesting schedules...');

  // Founders: 100M — 4-year vesting, 1-month cliff
  const founderTx = await devio.createVestingSchedule(
    founderWallet,
    ethers.parseEther('100000000'),
    1,   // 1-month cliff
    48   // 4-year vesting
  );
  await founderTx.wait();
  console.log(`  ✅ Founders  100M → ${founderWallet} (4yr, 1m cliff)`);

  // Core Devs: 60M — 4-year vesting, 12-month cliff
  const coreDevTx = await devio.createVestingSchedule(
    coreDevWallet,
    ethers.parseEther('60000000'),
    12,  // 1-year cliff
    48   // 4-year vesting
  );
  await coreDevTx.wait();
  console.log(`  ✅ Core Devs  60M → ${coreDevWallet} (4yr, 1yr cliff)`);

  // Advisors: 40M — 2-year vesting, no cliff
  const advisorTx = await devio.createVestingSchedule(
    advisorWallet,
    ethers.parseEther('40000000'),
    0,   // no cliff
    24   // 2-year vesting
  );
  await advisorTx.wait();
  console.log(`  ✅ Advisors   40M → ${advisorWallet} (2yr, no cliff)`);

  // Remaining 800M stays with the owner for treasury / community / seed allocation.
  // Transfer to treasury multisig before renouncing ownership (see TOKENOMICS.md).

  // ── Summary ────────────────────────────────────────────────────────
  console.log('\n📊 $DEVIO Distribution Plan:');
  console.log('═══════════════════════════════════════');
  console.log('Community Rewards:  400M (40%)');
  console.log('  Agent Earnings:   200M');
  console.log('  Staking Rewards:  150M');
  console.log('  Referral:          50M');
  console.log('Treasury:           300M (30%)');
  console.log('  Uniswap Liquidity:100M');
  console.log('  Revenue Reserve:  100M');
  console.log('  Growth Fund:      100M');
  console.log('Team:               200M (20%)  [vested above]');
  console.log('Seed Investors:     100M (10%)  [schedule separately]');
  console.log('───────────────────────────────────────');
  console.log('Total Supply:     1,000M (1B)');
  console.log('═══════════════════════════════════════');

  console.log(`\n✅ Deployment complete!`);
  console.log(`Token Address: ${tokenAddress}`);
  console.log('\nAdd to your .env:');
  console.log(`  DEVIO_TOKEN_ADDRESS=${tokenAddress}`);
  console.log('\nVerify on Basescan:');
  console.log(
    `  npx hardhat verify --network base ${tokenAddress} ${deployer.address}`
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
