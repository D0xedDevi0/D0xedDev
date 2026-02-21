/**
 * Deploy HandoffAnchor contract to Base Mainnet (or Base Sepolia for testing)
 *
 * Usage:
 *   npx hardhat run scripts/deploy-anchor.js --network base
 *   npx hardhat run scripts/deploy-anchor.js --network base-sepolia
 */

async function main() {
  const [deployer] = await ethers.getSigners();

  console.log('Deploying HandoffAnchor with account:', deployer.address);
  console.log('Account balance:', (await deployer.provider.getBalance(deployer.address)).toString());

  const HandoffAnchor = await ethers.getContractFactory('HandoffAnchor');
  const contract = await HandoffAnchor.deploy();
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  console.log('HandoffAnchor deployed to:', address);
  console.log('');
  console.log('Add to your .env:');
  console.log(`  HANDOFF_ANCHOR_ADDRESS=${address}`);
  console.log('');
  console.log('Verify on Basescan:');
  console.log(`  npx hardhat verify --network base ${address}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
