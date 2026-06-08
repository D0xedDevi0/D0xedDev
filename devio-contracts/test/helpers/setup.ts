/**
 * @file test/helpers/setup.ts
 * @description Shared test fixtures, deployment helpers, and constants for the
 *              D0xedDev Hardhat test suite.
 *
 * Hardhat 3 has no global `hre.ethers`. A network connection is created
 * explicitly; here we create it ONCE at module load (top-level await) and share
 * the connected `ethers` + `networkHelpers` with every test file that imports
 * this module, so individual tests don't each need a `before` hook.
 *
 * Usage (in any test file):
 *   import { ethers, networkHelpers, parseEther, deployDevio } from "./helpers/setup.js";
 */

import { network } from "hardhat";
import {
  parseEther,
  ZeroAddress,
  ZeroHash,
  keccak256,
  toUtf8Bytes,
  id,
} from "ethers";
import { expect } from "chai";

// ── Shared network connection (HH3) ──────────────────────────────────────────

const connection = await network.connect();

/** Connected ethers instance (signers, contract factories, provider). */
export const ethers = connection.ethers;
/** Hardhat network helpers (mine, time, loadFixture, …). */
export const networkHelpers = connection.networkHelpers;
/** ethers.js provider connected to the in-process network. */
export const provider = connection.ethers.provider;

// Re-export the pure ethers utilities so test files have a single import site.
export { parseEther, ZeroAddress, ZeroHash, keccak256, toUtf8Bytes, id };

type Signer = Awaited<ReturnType<typeof ethers.getSigners>>[number];
// Deployed contracts are accessed dynamically; TypeChain bindings can tighten
// this in a follow-up. Until then `any` keeps the dynamic ethers method access
// ergonomic without per-call casts.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DeployedContract = any;

// ── Constants ────────────────────────────────────────────────────────────────

export const AMOUNTS = {
  SMALL: parseEther("100"),
  MEDIUM: parseEther("1000"),
  LARGE: parseEther("100000"),
  SUPPLY: parseEther("1000000000"), // 1B DEVIO
};

export const USDC = {
  ONE: 1_000_000n, // 1 USDC (6 decimals)
  TEN: 10_000_000n, // 10 USDC
  HUNDRED: 100_000_000n, // 100 USDC
};

export const DURATIONS = {
  ONE_DAY: 24 * 60 * 60,
  ONE_WEEK: 7 * 24 * 60 * 60,
  ONE_MONTH: 30 * 24 * 60 * 60,
  SIX_MONTHS: 180 * 24 * 60 * 60,
};

export const ZERO_ADDRESS = ZeroAddress;

// ── Signer Helpers ───────────────────────────────────────────────────────────

/** Return the first N signers from Hardhat. */
export async function getSigners(n = 5): Promise<Signer[]> {
  const all = await ethers.getSigners();
  return all.slice(0, n);
}

// ── EVM Helpers ──────────────────────────────────────────────────────────────

export async function mineBlocks(n: number): Promise<void> {
  await networkHelpers.mine(n);
}

export async function increaseTime(seconds: number): Promise<void> {
  await networkHelpers.time.increase(seconds);
}

// ── Revert helper ────────────────────────────────────────────────────────────

export async function expectRevert(promise: Promise<unknown>): Promise<void> {
  let threw = false;
  try {
    await promise;
  } catch {
    threw = true;
  }
  expect(threw, "Expected transaction to revert").to.be.true;
}

// ── Event helpers ────────────────────────────────────────────────────────────

export async function getEvents(
  tx: { wait: () => Promise<{ logs: readonly unknown[] } | null> },
  contract: DeployedContract,
  eventName: string,
) {
  const receipt = await tx.wait();
  const iface = contract.interface;
  return (receipt?.logs ?? [])
    .map((log) => {
      try {
        return iface.parseLog(log);
      } catch {
        return null;
      }
    })
    .filter((e: { name?: string } | null) => e && e.name === eventName);
}

// ── Deployment Fixtures ──────────────────────────────────────────────────────

/** Deploy the main DEVIO token. */
export async function deployDevio(owner: Signer): Promise<DeployedContract> {
  const DEVIO = await ethers.getContractFactory("DEVIO");
  const devio = await DEVIO.deploy(owner.address);
  await devio.waitForDeployment();
  return devio;
}

/** Deploy a MockERC20 token. */
export async function deployMockERC20(
  name = "Mock Token",
  symbol = "MOCK",
  decimals = 18,
): Promise<DeployedContract> {
  const MockERC20 = await ethers.getContractFactory("MockERC20");
  const token = await MockERC20.deploy(name, symbol, decimals);
  await token.waitForDeployment();
  return token;
}

/** Deploy MockERC20Votes token. */
export async function deployMockVotes(
  name = "Mock DEVIO",
  symbol = "DEVIO",
): Promise<DeployedContract> {
  const MockVotes = await ethers.getContractFactory("MockERC20Votes");
  const token = await MockVotes.deploy(name, symbol);
  await token.waitForDeployment();
  return token;
}

/** Deploy MockAerodromeRouter wired to a given output token. */
export async function deployMockRouter(
  outputToken: DeployedContract,
): Promise<DeployedContract> {
  const Mock = await ethers.getContractFactory("MockAerodromeRouter");
  const router = await Mock.deploy(await outputToken.getAddress());
  await router.waitForDeployment();
  return router;
}

/**
 * Deploy DevioFlywheel with mock dependencies.
 * Returns { flywheel, mockDevio, mockUsdc, mockRouter }.
 */
export async function deployFlywheel(owner: Signer, burnBps = 1000n) {
  const mockDevio = await deployMockERC20("Mock DEVIO", "DEVIO", 18);
  const mockUsdc = await deployMockERC20("Mock USDC", "USDC", 6);
  const mockRouter = await deployMockRouter(mockDevio);

  // Fund the router so it can simulate swaps
  await mockDevio.mint(await mockRouter.getAddress(), parseEther("10000000"));

  const DevioFlywheel = await ethers.getContractFactory("DevioFlywheel");
  const flywheel = await DevioFlywheel.deploy(
    await mockDevio.getAddress(),
    await mockUsdc.getAddress(),
    await mockRouter.getAddress(),
    owner.address, // aerodromeFactory placeholder
    burnBps,
  );
  await flywheel.waitForDeployment();
  return { flywheel, mockDevio, mockUsdc, mockRouter };
}

/** Deploy DevioStaking with a mock DEVIO token. */
export async function deployStaking() {
  const mockDevio = await deployMockERC20("Mock DEVIO", "DEVIO", 18);
  const DevioStaking = await ethers.getContractFactory("DevioStaking");
  const staking = await DevioStaking.deploy(await mockDevio.getAddress());
  await staking.waitForDeployment();
  return { staking, mockDevio };
}

/** Deploy DevioMultisigVault with given signers and threshold. */
export async function deployMultisig(
  signers: string[],
  threshold: number,
): Promise<DeployedContract> {
  const DevioMultisigVault = await ethers.getContractFactory("DevioMultisigVault");
  const vault = await DevioMultisigVault.deploy(signers, threshold);
  await vault.waitForDeployment();
  return vault;
}

/** Deploy DevioTimelock with given params. */
export async function deployTimelock(
  minDelay: bigint | number,
  proposers: string[] = [],
  executors: string[] = [],
  admin: string,
): Promise<DeployedContract> {
  const DevioTimelock = await ethers.getContractFactory("DevioTimelock");
  const timelock = await DevioTimelock.deploy(minDelay, proposers, executors, admin);
  await timelock.waitForDeployment();
  return timelock;
}

/** Deploy DevioGovernor with token and timelock. */
export async function deployGovernor(
  tokenAddress: string,
  timelockAddress: string,
): Promise<DeployedContract> {
  const DevioGovernor = await ethers.getContractFactory("DevioGovernor");
  const governor = await DevioGovernor.deploy(tokenAddress, timelockAddress);
  await governor.waitForDeployment();
  return governor;
}

/** Deploy DevioBadge collection. */
export async function deployBadge(
  name = "Test Badge",
  symbol = "BADGE",
  maxSupply = 1000,
  mintPrice = 0n,
  uri = "ipfs://test/",
): Promise<DeployedContract> {
  const DevioBadge = await ethers.getContractFactory("DevioBadge");
  const badge = await DevioBadge.deploy(name, symbol, maxSupply, mintPrice, uri);
  await badge.waitForDeployment();
  return badge;
}

/** Deploy DevioLPLock. */
export async function deployLPLock(
  lpToken: string,
  beneficiary: string,
  unlockTime: bigint | number,
): Promise<DeployedContract> {
  const DevioLPLock = await ethers.getContractFactory("DevioLPLock");
  const lock = await DevioLPLock.deploy(lpToken, beneficiary, unlockTime);
  await lock.waitForDeployment();
  return lock;
}

/** Deploy DevioRiskManager. */
export async function deployRiskManager(
  dailyLimit: bigint | number,
  perUserLimit: bigint | number,
): Promise<DeployedContract> {
  const DevioRiskManager = await ethers.getContractFactory("DevioRiskManager");
  const rm = await DevioRiskManager.deploy(dailyLimit, perUserLimit);
  await rm.waitForDeployment();
  return rm;
}

/** Deploy DevioTreasuryManager. */
export async function deployTreasury(
  multisigAddress: string,
): Promise<DeployedContract> {
  const DevioTreasuryManager = await ethers.getContractFactory("DevioTreasuryManager");
  const treasury = await DevioTreasuryManager.deploy(multisigAddress);
  await treasury.waitForDeployment();
  return treasury;
}

/** Deploy DevioEmergencyShutdown. */
export async function deployEmergencyShutdown(
  safeAddress: string,
): Promise<DeployedContract> {
  const DevioEmergencyShutdown = await ethers.getContractFactory(
    "DevioEmergencyShutdown",
  );
  const shutdown = await DevioEmergencyShutdown.deploy(safeAddress);
  await shutdown.waitForDeployment();
  return shutdown;
}

/** Deploy DevioExecutionGuard. */
export async function deployExecutionGuard(
  maxAmount: bigint | number,
  cooldown: bigint | number,
): Promise<DeployedContract> {
  const DevioExecutionGuard = await ethers.getContractFactory("DevioExecutionGuard");
  const guard = await DevioExecutionGuard.deploy(maxAmount, cooldown);
  await guard.waitForDeployment();
  return guard;
}

/** Deploy DevioFallbackHandler. */
export async function deployFallbackHandler(
  treasuryAddress: string,
): Promise<DeployedContract> {
  const DevioFallbackHandler = await ethers.getContractFactory("DevioFallbackHandler");
  const handler = await DevioFallbackHandler.deploy(treasuryAddress);
  await handler.waitForDeployment();
  return handler;
}
