/**
 * @file test/helpers/setup.js
 * @description Shared test fixtures, deployment helpers, and constants for the
 *              D0xedDev Hardhat test suite.
 *
 * Usage (in any test file):
 *   import { deployDevio, deployFlywheel, AMOUNTS, ... } from './helpers/setup.js';
 */

import { expect } from 'chai';
import hre from 'hardhat';

// ── Constants ────────────────────────────────────────────────────────────────

export const AMOUNTS = {
  SMALL:  hre.ethers.parseEther('100'),
  MEDIUM: hre.ethers.parseEther('1000'),
  LARGE:  hre.ethers.parseEther('100000'),
  SUPPLY: hre.ethers.parseEther('1000000000'), // 1B DEVIO
};

export const USDC = {
  ONE:     1_000_000n,   // 1 USDC (6 decimals)
  TEN:    10_000_000n,   // 10 USDC
  HUNDRED: 100_000_000n, // 100 USDC
};

export const DURATIONS = {
  ONE_DAY:   24 * 60 * 60,
  ONE_WEEK:  7 * 24 * 60 * 60,
  ONE_MONTH: 30 * 24 * 60 * 60,
  SIX_MONTHS: 180 * 24 * 60 * 60,
};

export const ZERO_ADDRESS = hre.ethers.ZeroAddress;

// ── Signer Helpers ───────────────────────────────────────────────────────────

/**
 * Return the first N signers from Hardhat.
 * @param {number} n - number of signers to return (default 5)
 */
export async function getSigners(n = 5) {
  const all = await hre.ethers.getSigners();
  return all.slice(0, n);
}

// ── EVM Helpers ──────────────────────────────────────────────────────────────

export async function mineBlocks(n) {
  for (let i = 0; i < n; i++) {
    await hre.network.provider.send('evm_mine');
  }
}

export async function increaseTime(seconds) {
  await hre.network.provider.send('evm_increaseTime', [seconds]);
  await hre.network.provider.send('evm_mine');
}

// ── Revert helper ────────────────────────────────────────────────────────────

export async function expectRevert(promise) {
  let threw = false;
  try {
    await promise;
  } catch {
    threw = true;
  }
  expect(threw, 'Expected transaction to revert').to.be.true;
}

// ── Event helpers ────────────────────────────────────────────────────────────

export async function getEvents(tx, contract, eventName) {
  const receipt = await tx.wait();
  const iface = contract.interface;
  return receipt.logs
    .map((log) => { try { return iface.parseLog(log); } catch { return null; } })
    .filter((e) => e && e.name === eventName);
}

// ── Deployment Fixtures ──────────────────────────────────────────────────────

/**
 * Deploy the main DEVIO token.
 */
export async function deployDevio(owner) {
  const DEVIO = await hre.ethers.getContractFactory('DEVIO');
  const devio = await DEVIO.deploy(owner.address);
  await devio.waitForDeployment();
  return devio;
}

/**
 * Deploy a MockERC20 token.
 */
export async function deployMockERC20(name = 'Mock Token', symbol = 'MOCK', decimals = 18) {
  const MockERC20 = await hre.ethers.getContractFactory('MockERC20');
  const token = await MockERC20.deploy(name, symbol, decimals);
  await token.waitForDeployment();
  return token;
}

/**
 * Deploy MockERC20Votes token.
 */
export async function deployMockVotes(name = 'Mock DEVIO', symbol = 'DEVIO') {
  const MockVotes = await hre.ethers.getContractFactory('MockERC20Votes');
  const token = await MockVotes.deploy(name, symbol);
  await token.waitForDeployment();
  return token;
}

/**
 * Deploy MockAerodromeRouter wired to a given output token.
 */
export async function deployMockRouter(outputToken) {
  const Mock = await hre.ethers.getContractFactory('MockAerodromeRouter');
  const router = await Mock.deploy(await outputToken.getAddress());
  await router.waitForDeployment();
  return router;
}

/**
 * Deploy DevioFlywheel with mock dependencies.
 * Returns { flywheel, mockDevio, mockUsdc, mockRouter }.
 */
export async function deployFlywheel(owner, burnBps = 1000n) {
  const mockDevio  = await deployMockERC20('Mock DEVIO', 'DEVIO', 18);
  const mockUsdc   = await deployMockERC20('Mock USDC',  'USDC',  6);
  const mockRouter = await deployMockRouter(mockDevio);

  // Fund the router so it can simulate swaps
  await mockDevio.mint(await mockRouter.getAddress(), hre.ethers.parseEther('10000000'));

  const DevioFlywheel = await hre.ethers.getContractFactory('DevioFlywheel');
  const flywheel = await DevioFlywheel.deploy(
    await mockDevio.getAddress(),
    await mockUsdc.getAddress(),
    await mockRouter.getAddress(),
    owner.address, // aerodromeFactory placeholder
    burnBps
  );
  await flywheel.waitForDeployment();
  return { flywheel, mockDevio, mockUsdc, mockRouter };
}

/**
 * Deploy DevioStaking with a mock DEVIO token.
 */
export async function deployStaking() {
  const mockDevio = await deployMockERC20('Mock DEVIO', 'DEVIO', 18);
  const DevioStaking = await hre.ethers.getContractFactory('DevioStaking');
  const staking = await DevioStaking.deploy(await mockDevio.getAddress());
  await staking.waitForDeployment();
  return { staking, mockDevio };
}

/**
 * Deploy DevioMultisigVault with given signers and threshold.
 */
export async function deployMultisig(signers, threshold) {
  const DevioMultisigVault = await hre.ethers.getContractFactory('DevioMultisigVault');
  const vault = await DevioMultisigVault.deploy(signers, threshold);
  await vault.waitForDeployment();
  return vault;
}

/**
 * Deploy DevioTimelock with given params.
 */
export async function deployTimelock(minDelay, proposers = [], executors = [], admin) {
  const DevioTimelock = await hre.ethers.getContractFactory('DevioTimelock');
  const timelock = await DevioTimelock.deploy(minDelay, proposers, executors, admin);
  await timelock.waitForDeployment();
  return timelock;
}

/**
 * Deploy DevioGovernor with token and timelock.
 */
export async function deployGovernor(tokenAddress, timelockAddress) {
  const DevioGovernor = await hre.ethers.getContractFactory('DevioGovernor');
  const governor = await DevioGovernor.deploy(tokenAddress, timelockAddress);
  await governor.waitForDeployment();
  return governor;
}

/**
 * Deploy DevioBadge collection.
 */
export async function deployBadge(
  name = 'Test Badge',
  symbol = 'BADGE',
  maxSupply = 1000,
  mintPrice = 0n,
  uri = 'ipfs://test/'
) {
  const DevioBadge = await hre.ethers.getContractFactory('DevioBadge');
  const badge = await DevioBadge.deploy(name, symbol, maxSupply, mintPrice, uri);
  await badge.waitForDeployment();
  return badge;
}

/**
 * Deploy DevioLPLock.
 */
export async function deployLPLock(lpToken, beneficiary, unlockTime) {
  const DevioLPLock = await hre.ethers.getContractFactory('DevioLPLock');
  const lock = await DevioLPLock.deploy(lpToken, beneficiary, unlockTime);
  await lock.waitForDeployment();
  return lock;
}

/**
 * Deploy DevioRiskManager.
 */
export async function deployRiskManager(dailyLimit, perUserLimit) {
  const DevioRiskManager = await hre.ethers.getContractFactory('DevioRiskManager');
  const rm = await DevioRiskManager.deploy(dailyLimit, perUserLimit);
  await rm.waitForDeployment();
  return rm;
}

/**
 * Deploy DevioTreasuryManager.
 */
export async function deployTreasury(multisigAddress) {
  const DevioTreasuryManager = await hre.ethers.getContractFactory('DevioTreasuryManager');
  const treasury = await DevioTreasuryManager.deploy(multisigAddress);
  await treasury.waitForDeployment();
  return treasury;
}

/**
 * Deploy DevioEmergencyShutdown.
 */
export async function deployEmergencyShutdown(safeAddress) {
  const DevioEmergencyShutdown = await hre.ethers.getContractFactory('DevioEmergencyShutdown');
  const shutdown = await DevioEmergencyShutdown.deploy(safeAddress);
  await shutdown.waitForDeployment();
  return shutdown;
}

/**
 * Deploy DevioExecutionGuard.
 */
export async function deployExecutionGuard(maxAmount, cooldown) {
  const DevioExecutionGuard = await hre.ethers.getContractFactory('DevioExecutionGuard');
  const guard = await DevioExecutionGuard.deploy(maxAmount, cooldown);
  await guard.waitForDeployment();
  return guard;
}

/**
 * Deploy DevioFallbackHandler.
 */
export async function deployFallbackHandler(treasuryAddress) {
  const DevioFallbackHandler = await hre.ethers.getContractFactory('DevioFallbackHandler');
  const handler = await DevioFallbackHandler.deploy(treasuryAddress);
  await handler.waitForDeployment();
  return handler;
}
