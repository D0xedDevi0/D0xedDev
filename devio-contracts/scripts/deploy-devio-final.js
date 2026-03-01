import hre from "hardhat";

async function main() {
  const ethers = hre.ethers;
  const [deployer] = await ethers.getSigners();
  const network = hre.network.name;

  console.log('🚀 Deploying $DEVIO token...');
  console.log(`📝 Network:  ${network}`);
  console.log(`📝 Deployer: ${deployer.address}`);
  console.log(
    `💰 Balance:  ${ethers.formatEther(await deployer.provider.getBalance(deployer.address))} ETH`
  );

  const FOUNDER_WALLET = process.env.FOUNDER_WALLET || '';
  const CORE_DEV_WALLET = process.env.CORE_DEV_WALLET || '';
  const ADVISOR_WALLET = process.env.ADVISOR_WALLET || '';

  if (network === 'base') {
    if (!FOUNDER_WALLET || FOUNDER_WALLET === '') {
      throw new Error('❌ FOUNDER_WALLET not set.');
    }
  }

  const founderWallet = FOUNDER_WALLET || deployer.address;
  const coreDevWallet = CORE_DEV_WALLET || deployer.address;
  const advisorWallet = ADVISOR_WALLET || deployer.address;

  const DEVIO = await ethers.getContractFactory('DEVIO');
  const devio = await DEVIO.deploy(deployer.address);
  await devio.waitForDeployment();

  const tokenAddress = await devio.getAddress();
  console.log(`\n✅ $DEVIO deployed to: ${tokenAddress}`);
  console.log(`📊 Total supply: ${ethers.formatEther(await devio.totalSupply())} DEVIO`);

  console.log('\n📅 Creating vesting schedules...');

  const founderTx = await devio.createVestingSchedule(
    founderWallet,
    ethers.parseEther('100000000'),
    1, 48
  );
  await founderTx.wait();
  console.log(`  ✅ Founders  100M → ${founderWallet} (4yr, 1m cliff)`);

  const coreDevTx = await devio.createVestingSchedule(
    coreDevWallet,
    ethers.parseEther('60000000'),
    12, 48
  );
  await coreDevTx.wait();
  console.log(`  ✅ Core Devs  60M → ${coreDevWallet} (4yr, 1yr cliff)`);

  const advisorTx = await devio.createVestingSchedule(
    advisorWallet,
    ethers.parseEther('40000000'),
    0, 24
  );
  await advisorTx.wait();
  console.log(`  ✅ Advisors   40M → ${advisorWallet} (2yr, no cliff)`);

  console.log(`\n✅ Deployment complete!`);
  console.log(`Token Address: ${tokenAddress}`);
  console.log('\nAdd to your .env:');
  console.log(`  DEVIO_TOKEN_ADDRESS=${tokenAddress}`);
}

main().then(() => process.exit(0)).catch((error) => {
  console.error(error);
  process.exit(1);
});
