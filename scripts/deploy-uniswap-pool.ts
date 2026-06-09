/**
 * Deploy a Uniswap V3 DEVIO/USDC pool + seed full-range liquidity (Hardhat 3).
 *
 * This is a *script interaction* (approve + NonfungiblePositionManager.mint
 * against the live mainnet Uniswap contracts), not a contract deployment, so it
 * stays a script rather than a Hardhat Ignition module.
 *
 * Hardhat 3 has no global `ethers`/`hre`; the network connection is explicit.
 * The network defaults to `base` and can be overridden with DEPLOY_NETWORK:
 *
 *   cd devio-contracts && npx hardhat run ../scripts/deploy-uniswap-pool.ts
 *   cd devio-contracts && DEPLOY_NETWORK=base-sepolia npx hardhat run ../scripts/deploy-uniswap-pool.ts
 *
 * Prerequisites:
 *   - DEVIO token deployed (set DEVIO_TOKEN_ADDRESS in .env)
 *   - Deployer wallet holds 100M $DEVIO + 40K USDC
 *
 * ⚠️ Review-validated only — it touches live mainnet liquidity and cannot be
 *    exercised by CI. Rehearse on Base Sepolia before mainnet.
 */
import { network } from "hardhat";

// Uniswap V3 addresses on Base Mainnet
const UNISWAP_V3_FACTORY = "0x33128a8fC17869897dcE68Ed026d694621f6FDaD"; // Factory
const UNISWAP_V3_POSITION_MANAGER = "0xC36442b4a4522E871399CD717aBDD847Ab11218f"; // NonfungiblePositionManager

const USDC_ADDRESS = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"; // USDC on Base Mainnet
const DEVIO_ADDRESS =
  process.env.DEVIO_TOKEN_ADDRESS || "0xb8a99FB2000D311C4408DBA523Ba4B3A361991b6";

async function deployPool() {
  const networkName = process.env.DEPLOY_NETWORK || "base";
  const { ethers } = await network.connect(networkName);

  if (!DEVIO_ADDRESS) {
    throw new Error("❌ DEVIO_TOKEN_ADDRESS not set in environment. Deploy the token first.");
  }

  console.log("🦄 Deploying Uniswap V3 DEVIO/USDC Pool...");

  const [deployer] = await ethers.getSigners();
  console.log(`📝 Network:  ${networkName}`);
  console.log(`📝 Deployer: ${deployer.address}`);
  console.log(
    `💰 Balance:  ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} ETH`,
  );

  // Define token ordering (Uniswap V3 requires token0 < token1 by address)
  const [token0Address, token1Address] =
    USDC_ADDRESS.toLowerCase() < DEVIO_ADDRESS.toLowerCase()
      ? [USDC_ADDRESS, DEVIO_ADDRESS]
      : [DEVIO_ADDRESS, USDC_ADDRESS];

  const isUSDCToken0 = token0Address === USDC_ADDRESS;

  // Liquidity amounts
  const DEVIO_AMOUNT = ethers.parseEther("100000000"); // 100M DEVIO (18 decimals)
  const USDC_AMOUNT = ethers.parseUnits("40000", 6); // 40K USDC (6 decimals)

  const amount0Desired = isUSDCToken0 ? USDC_AMOUNT : DEVIO_AMOUNT;
  const amount1Desired = isUSDCToken0 ? DEVIO_AMOUNT : USDC_AMOUNT;

  // Factory interface
  const factory = new ethers.Contract(
    UNISWAP_V3_FACTORY,
    ["function getPool(address, address, uint24) external view returns (address)"],
    ethers.provider,
  );

  // Check if pool already exists
  const existingPool = await factory.getPool(DEVIO_ADDRESS, USDC_ADDRESS, 3000);
  if (existingPool !== ethers.ZeroAddress) {
    console.log(`⚠️  Pool already exists at: ${existingPool}`);
    console.log("Add to your .env:");
    console.log(`  UNISWAP_V3_POOL_ADDRESS=${existingPool}`);
    return existingPool;
  }

  console.log("✅ No existing pool found — creating new DEVIO/USDC pool (0.3% fee)...");

  // Approve tokens to NonfungiblePositionManager
  const devioContract = new ethers.Contract(
    DEVIO_ADDRESS,
    ["function approve(address spender, uint256 amount) external returns (bool)"],
    deployer,
  );
  const usdcContract = new ethers.Contract(
    USDC_ADDRESS,
    ["function approve(address spender, uint256 amount) external returns (bool)"],
    deployer,
  );

  console.log("✅ Approving DEVIO...");
  let tx = await devioContract.approve(UNISWAP_V3_POSITION_MANAGER, DEVIO_AMOUNT);
  await tx.wait();

  console.log("✅ Approving USDC...");
  tx = await usdcContract.approve(UNISWAP_V3_POSITION_MANAGER, USDC_AMOUNT);
  await tx.wait();

  // NonfungiblePositionManager mint
  const positionManager = new ethers.Contract(
    UNISWAP_V3_POSITION_MANAGER,
    [
      "function mint((address token0, address token1, uint24 fee, int24 tickLower, int24 tickUpper, uint256 amount0Desired, uint256 amount1Desired, uint256 amount0Min, uint256 amount1Min, address recipient, uint256 deadline)) external payable returns (uint256 tokenId, uint128 liquidity, uint256 amount0, uint256 amount1)",
    ],
    deployer,
  );

  const deadline = Math.floor(Date.now() / 1000) + 3600; // 1 hour from now

  console.log("💧 Minting full-range liquidity position...");
  tx = await positionManager.mint({
    token0: token0Address,
    token1: token1Address,
    fee: 3000, // 0.3%
    tickLower: -887220, // Full range lower tick (rounded to fee spacing)
    tickUpper: 887220, // Full range upper tick
    amount0Desired,
    amount1Desired,
    amount0Min: 0, // Slippage tolerance: set to ~95% of desired in production to prevent MEV attacks
    amount1Min: 0, // e.g. amount0Min: (amount0Desired * 95n) / 100n
    recipient: deployer.address,
    deadline,
  });

  const receipt = await tx.wait();
  console.log(`✅ Position minted! Tx: ${receipt?.hash}`);

  // Retrieve pool address
  const newPool = await factory.getPool(DEVIO_ADDRESS, USDC_ADDRESS, 3000);
  console.log(`\n📊 DEVIO/USDC Pool Deployed:`);
  console.log(`   Pool:          ${newPool}`);
  console.log(`   Token pair:    DEVIO / USDC`);
  console.log(`   Liquidity:     100M DEVIO + 40K USDC`);
  console.log(`   Initial price: $0.0004 per DEVIO`);
  console.log(`   Fee tier:      0.3%`);
  console.log("\nAdd to your .env:");
  console.log(`  UNISWAP_V3_POOL_ADDRESS=${newPool}`);

  return newPool;
}

deployPool()
  .then(() => {
    console.log("\n✅ Deployment complete!");
    process.exit(0);
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
