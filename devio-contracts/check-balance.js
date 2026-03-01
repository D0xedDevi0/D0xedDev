async function main() {
  const [deployer] = await ethers.getSigners();
  const balance = await deployer.provider.getBalance(deployer.address);
  
  console.log(`🔍 Deployment Wallet Check:`);
  console.log(`Address: ${deployer.address}`);
  console.log(`Balance: ${ethers.formatEther(balance)} ETH on ${hre.network.name}`);
  
  if (balance < ethers.parseEther("0.001")) {
    console.warn(`⚠️  Low balance! You may need more ETH for deployment.`);
  } else {
    console.log(`✅ Sufficient balance for deployment`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
