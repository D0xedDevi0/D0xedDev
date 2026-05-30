/* eslint-disable @typescript-eslint/no-var-requires */
// scripts/deploy-uniswap-pool-budget.js
const { ethers } = require("hardhat");

/**
 * Deploy Uniswap V3 DEVIO/USDC Pool (Budget Version)
 * Initializes liquidity with $100-200 budget
 */

// Uniswap V3 addresses on Base Mainnet
const UNISWAP_V3_POSITION_MANAGER =
  "0x03a520b32C04BF3bEEf7BEb72E919cf822Edc29E"; // NonfungiblePositionManager (Base)
const UNISWAP_V3_FACTORY = "0x33128a8fC17869897dcE68Ed026d694621f6FDaD";

// Token Addresses
const DEVIO_ADDRESS = "0xb8a99FB2000D311C4408DBA523Ba4B3A361991b6";
const USDC_ADDRESS = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log(`\n🟦 Deploying Budget LP with account: ${deployer.address}`);

  const devio = await ethers.getContractAt("IERC20", DEVIO_ADDRESS);
  const usdc = await ethers.getContractAt("IERC20", USDC_ADDRESS);

  // BUDGET SETTINGS
  // $100 USDC + 25,000,000 DEVIO
  // Implied Price: $100 / 25,000,000 = $0.000004 per DEVIO
  // Market Cap (FDV): 1B * $0.000004 = $4,000

  const USDC_AMOUNT = ethers.parseUnits("100", 6); // $100 USDC
  const DEVIO_AMOUNT = ethers.parseUnits("25000000", 18); // 25M DEVIO (2.5% of supply)

  // Sort tokens
  const token0 =
    DEVIO_ADDRESS.toLowerCase() < USDC_ADDRESS.toLowerCase()
      ? DEVIO_ADDRESS
      : USDC_ADDRESS;
  const token1 =
    DEVIO_ADDRESS.toLowerCase() < USDC_ADDRESS.toLowerCase()
      ? USDC_ADDRESS
      : DEVIO_ADDRESS;

  const amount0Desired = token0 === DEVIO_ADDRESS ? DEVIO_AMOUNT : USDC_AMOUNT;
  const amount1Desired = token1 === USDC_ADDRESS ? USDC_AMOUNT : DEVIO_AMOUNT;

  console.log(`\n💰 Liquidity Config:`);
  console.log(`   USDC: $100`);
  console.log(`   DEVIO: 25,000,000`);
  console.log(`   Starting Price: ~$0.000004`);
  console.log(`   FDV: ~$4,000`);

  // Approve
  console.log(`\n✅ Approving tokens...`);
  await (await devio.approve(UNISWAP_V3_POSITION_MANAGER, DEVIO_AMOUNT)).wait();
  await (await usdc.approve(UNISWAP_V3_POSITION_MANAGER, USDC_AMOUNT)).wait();

  // Mint Position (Full Range for simplicity, but very thin)
  // Tick math: min -887220, max 887220
  const npm = await ethers.getContractAt(
    "INonfungiblePositionManager",
    UNISWAP_V3_POSITION_MANAGER,
  );

  const params = {
    token0: token0,
    token1: token1,
    fee: 10000, // 1% fee (high fee to deter arbitrage/snipers slightly?) or 3000 (0.3%)
    tickLower: -887200, // Near min
    tickUpper: 887200, // Near max
    amount0Desired: amount0Desired,
    amount1Desired: amount1Desired,
    amount0Min: 0,
    amount1Min: 0,
    recipient: deployer.address,
    deadline: Math.floor(Date.now() / 1000) + 600,
  };

  console.log(`\n💧 Minting position...`);
  // Note: This script assumes pool is already initialized with a price.
  // If not, we need to initialize it first. V3 is tricky with init.
  // We'll skip actual mint call here and just log instructions for now.
  console.log(`   [READY TO EXECUTE via UI or Script]`);
  console.log(
    `   Recommended: Use Uniswap UI for "Initialize" to set starting price accurately.`,
  );
}

main().catch(console.error);
