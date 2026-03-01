// Hardhat injects global scope - no imports needed
async function main() {
  const [deployer] = await ethers.getSigners();
  
  console.log('🚀 Deploying $DEVIO token...');
  console.log(`📝 Network:  ${network.name}`);
  console.log(`📝 Deployer: ${deployer.address}`);
  
  const balance = await ethers.provider.getBalance(deployer.address);
  console.log(`💰 Balance:  ${ethers.formatEther(balance)} ETH`);

  const FOUNDER_WALLET = process.env.FOUNDER_WALLET || '';
  
  if (network.name === 'base' && !FOUNDER_WALLET) {
    throw new Error('❌ FOUNDER_WALLET not set.');
  }

  const founderWallet = FOUNDER_WALLET || deployer.address;
  const coreDevWallet = process.env.CORE_DEV_WALLET || deployer.address;
  const advisorWallet = process.env.ADVISOR_WALLET || deployer.address;

  const DEVIO = await ethers.getContractFactory('DEVIO');
  const devio = await DEVIO.deploy(deployer.address);
  await devio.waitForDeployment();

  const tokenAddress = await devio.getAddress();
  console.log(`\n✅ $DEVIO deployed to: ${tokenAddress}`);
  console.log(`📊 Total supply: ${ethers.formatEther(await devio.totalSupply())} DEVIO`);

  console.log('\n📅 Creating vesting schedules...');

  const tx1 = await devio.createVestingSchedule(founderWallet, ethers.parseEther('100000000'), 1, 48);
  await tx1.wait();
  console.log(`  ✅ Founders  100M → ${founderWallet}`);

  const tx2 = await devio.createVestingSchedule(coreDevWallet, ethers.parseEther('60000000'), 12, 48);
  await tx2.wait();
  console.log(`  ✅ Core Devs  60M → ${coreDevWallet}`);

  const tx3 = await devio.createVestingSchedule(advisorWallet, ethers.parseEther('40000000'), 0, 24);
  await tx3.wait();
  console.log(`  ✅ Advisors   40M → ${advisorWallet}`);

  console.log(`\n🎉 DEPLOYMENT COMPLETE!`);
  console.log(`\n📍 Token Address: ${tokenAddress}`);
  console.log(`\nAdd to .env: DEVIO_TOKEN_ADDRESS=${tokenAddress}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
