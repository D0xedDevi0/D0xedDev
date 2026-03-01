
import { ethers } from "hardhat";

async function main() {
  const [deployer] = await ethers.getSigners();
  const USDC_ADDRESS = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
  
  console.log(`Checking balance for: ${deployer.address}`);

  const abi = [
    "function balanceOf(address owner) view returns (uint256)",
    "function decimals() view returns (uint8)"
  ];
  
  const usdc = new ethers.Contract(USDC_ADDRESS, abi, deployer);
  const balance = await usdc.balanceOf(deployer.address);
  const decimals = await usdc.decimals();
  
  console.log(`USDC Balance: ${ethers.formatUnits(balance, decimals)} USDC`);
  
  if (balance < ethers.parseUnits("40000", decimals)) {
    console.error("❌ Insufficient USDC balance for LP (Need 40,000 USDC)");
    process.exit(1);
  } else {
    console.log("✅ Sufficient USDC balance.");
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
