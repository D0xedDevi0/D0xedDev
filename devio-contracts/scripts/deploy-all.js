/**
 * deploy-all.js — Deploy Token → Governor → Staking in sequence.
 *
 * Usage:
 *   npx hardhat run scripts/deploy-all.js --network base
 *   npx hardhat run scripts/deploy-all.js --network base-sepolia
 *
 * Required env vars (in ../.env):
 *   DEVIO_WALLET_KEY      — deployer private key (Hardhat config); also accepts DEPLOYER_PRIVATE_KEY
 *   BASESCAN_API_KEY      — for contract verification
 *
 * Optional (skip individual deploys if already deployed):
 *   DEVIO_TOKEN_ADDRESS   — set to skip token deployment
 *   DEVIO_GOVERNOR_ADDRESS — set to skip governor deployment
 *   DEVIO_STAKING_ADDRESS  — set to skip staking deployment
 *
 * After deployment, saves a JSON manifest to:
 *   ../deployments/all-<network>-<timestamp>.json
 */

import hre from 'hardhat';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const { ethers } = hre;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  const [deployer] = await ethers.getSigners();
  const network = hre.network.name;
  const balance = await deployer.provider.getBalance(deployer.address);

  console.log('╔══════════════════════════════════════════════╗');
  console.log('║   D0xedDev — deploy-all.js                   ║');
  console.log('╚══════════════════════════════════════════════╝');
  console.log(`📝 Network:   ${network}`);
  console.log(`📝 Deployer:  ${deployer.address}`);
  console.log(`💰 Balance:   ${ethers.formatEther(balance)} ETH`);
  console.log('');

  const addresses = {
    DEVIO: '',
    DevioGovernor: '',
    DevioTimelock: '',
    DevioStaking: '',
  };

  // ── Step 1: Deploy DEVIO Token ────────────────────────────────────
  if (process.env.DEVIO_TOKEN_ADDRESS) {
    const existing = ethers.getAddress(process.env.DEVIO_TOKEN_ADDRESS);
    console.log(`⏭️  Skipping DEVIO token deploy — using existing: ${existing}`);
    addresses.DEVIO = existing;
  } else {
    console.log('🪙 Step 1: Deploying DEVIO Token...');
    const DEVIO = await ethers.getContractFactory('DEVIO');
    const devio = await DEVIO.deploy(deployer.address);
    await devio.waitForDeployment();
    addresses.DEVIO = await devio.getAddress();
    console.log(`✅ DEVIO deployed to: ${addresses.DEVIO}`);

    if (process.env.BASESCAN_API_KEY && network !== 'hardhat' && network !== 'localhost') {
      console.log('\n🔍 Verifying DEVIO on Basescan (10s)...');
      await new Promise((r) => setTimeout(r, 10_000));
      try {
        await hre.run('verify:verify', {
          address: addresses.DEVIO,
          constructorArguments: [deployer.address],
        });
        console.log('✅ DEVIO verified on Basescan');
      } catch (err) {
        console.warn('⚠️  DEVIO verification failed:', err.message);
      }
    }
  }

  // ── Step 2: Deploy Governor + Timelock ───────────────────────────
  if (process.env.DEVIO_GOVERNOR_ADDRESS) {
    const existingGov = ethers.getAddress(process.env.DEVIO_GOVERNOR_ADDRESS);
    const existingTl = process.env.DEVIO_TIMELOCK_ADDRESS
      ? ethers.getAddress(process.env.DEVIO_TIMELOCK_ADDRESS)
      : '0x0000000000000000000000000000000000000000';
    console.log(`⏭️  Skipping Governor deploy — using existing: ${existingGov}`);
    addresses.DevioGovernor = existingGov;
    addresses.DevioTimelock = existingTl;
  } else {
    console.log('\n🏛️  Step 2: Deploying DevioTimelock + DevioGovernor...');

    const MIN_DELAY = 48 * 60 * 60; // 48 hours
    const DevioTimelock = await ethers.getContractFactory('DevioTimelock');
    const timelock = await DevioTimelock.deploy(MIN_DELAY, [], [], deployer.address);
    await timelock.waitForDeployment();
    addresses.DevioTimelock = await timelock.getAddress();
    console.log(`✅ DevioTimelock deployed to: ${addresses.DevioTimelock}`);

    const DevioGovernor = await ethers.getContractFactory('DevioGovernor');
    const governor = await DevioGovernor.deploy(addresses.DEVIO, addresses.DevioTimelock);
    await governor.waitForDeployment();
    addresses.DevioGovernor = await governor.getAddress();
    console.log(`✅ DevioGovernor deployed to: ${addresses.DevioGovernor}`);

    // Configure timelock roles
    console.log('\n🔐 Configuring Timelock roles...');
    const PROPOSER_ROLE  = await timelock.PROPOSER_ROLE();
    const CANCELLER_ROLE = await timelock.CANCELLER_ROLE();
    const EXECUTOR_ROLE  = await timelock.EXECUTOR_ROLE();
    const DEFAULT_ADMIN  = await timelock.DEFAULT_ADMIN_ROLE();

    await timelock.grantRole(PROPOSER_ROLE, addresses.DevioGovernor);
    console.log('  ✅ Governor granted PROPOSER_ROLE');
    await timelock.grantRole(CANCELLER_ROLE, addresses.DevioGovernor);
    console.log('  ✅ Governor granted CANCELLER_ROLE');
    await timelock.grantRole(EXECUTOR_ROLE, ethers.ZeroAddress);
    console.log('  ✅ Open executor role granted (address(0))');
    await timelock.renounceRole(DEFAULT_ADMIN, deployer.address);
    console.log('  ✅ Deployer renounced DEFAULT_ADMIN_ROLE');

    if (process.env.BASESCAN_API_KEY && network !== 'hardhat' && network !== 'localhost') {
      console.log('\n🔍 Verifying Governor + Timelock on Basescan (15s)...');
      await new Promise((r) => setTimeout(r, 15_000));
      try {
        await hre.run('verify:verify', {
          address: addresses.DevioTimelock,
          constructorArguments: [MIN_DELAY, [], [], deployer.address],
        });
        console.log('  ✅ DevioTimelock verified');
      } catch (err) {
        console.warn('  ⚠️  Timelock verification failed:', err.message);
      }
      try {
        await hre.run('verify:verify', {
          address: addresses.DevioGovernor,
          constructorArguments: [addresses.DEVIO, addresses.DevioTimelock],
        });
        console.log('  ✅ DevioGovernor verified');
      } catch (err) {
        console.warn('  ⚠️  Governor verification failed:', err.message);
      }
    }
  }

  // ── Step 3: Deploy Staking ────────────────────────────────────────
  if (process.env.DEVIO_STAKING_ADDRESS) {
    const existingStake = ethers.getAddress(process.env.DEVIO_STAKING_ADDRESS);
    console.log(`⏭️  Skipping Staking deploy — using existing: ${existingStake}`);
    addresses.DevioStaking = existingStake;
  } else {
    console.log('\n🥩 Step 3: Deploying DevioStaking...');
    const DevioStaking = await ethers.getContractFactory('DevioStaking');
    const staking = await DevioStaking.deploy(addresses.DEVIO);
    await staking.waitForDeployment();
    addresses.DevioStaking = await staking.getAddress();
    console.log(`✅ DevioStaking deployed to: ${addresses.DevioStaking}`);

    if (process.env.BASESCAN_API_KEY && network !== 'hardhat' && network !== 'localhost') {
      console.log('\n🔍 Verifying DevioStaking on Basescan (10s)...');
      await new Promise((r) => setTimeout(r, 10_000));
      try {
        await hre.run('verify:verify', {
          address: addresses.DevioStaking,
          constructorArguments: [addresses.DEVIO],
        });
        console.log('✅ DevioStaking verified on Basescan');
      } catch (err) {
        console.warn('⚠️  Staking verification failed:', err.message);
      }
    }
  }

  // ── Save manifest ─────────────────────────────────────────────────
  const deploymentsDir = path.resolve(__dirname, '../../deployments');
  if (!fs.existsSync(deploymentsDir)) {
    fs.mkdirSync(deploymentsDir, { recursive: true });
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const manifestPath = path.join(deploymentsDir, `all-${network}-${timestamp}.json`);
  const manifest = {
    network,
    chainId: (await deployer.provider.getNetwork()).chainId.toString(),
    deployedAt: new Date().toISOString(),
    deployer: deployer.address,
    contracts: {
      DEVIO: { address: addresses.DEVIO },
      DevioGovernor: { address: addresses.DevioGovernor },
      DevioTimelock: { address: addresses.DevioTimelock },
      DevioStaking: { address: addresses.DevioStaking },
    },
  };
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(`\n📄 Manifest saved to: ${manifestPath}`);

  // ── Summary ────────────────────────────────────────────────────────
  console.log('\n══════════════════════════════════════════════');
  console.log('✅ deploy-all.js — Deployment Summary');
  console.log('══════════════════════════════════════════════');
  console.log(`Network:            ${network}`);
  console.log(`DEVIO Token:        ${addresses.DEVIO}`);
  console.log(`DevioGovernor:      ${addresses.DevioGovernor}`);
  console.log(`DevioTimelock:      ${addresses.DevioTimelock}`);
  console.log(`DevioStaking:       ${addresses.DevioStaking}`);
  console.log('══════════════════════════════════════════════');
  console.log('\nAdd to your .env:');
  console.log(`  DEVIO_TOKEN_ADDRESS=${addresses.DEVIO}`);
  console.log(`  DEVIO_GOVERNOR_ADDRESS=${addresses.DevioGovernor}`);
  console.log(`  DEVIO_TIMELOCK_ADDRESS=${addresses.DevioTimelock}`);
  console.log(`  DEVIO_STAKING_ADDRESS=${addresses.DevioStaking}`);
  if (network === 'base') {
    console.log('\nBasescan links:');
    console.log(`  https://basescan.org/address/${addresses.DEVIO}`);
    console.log(`  https://basescan.org/address/${addresses.DevioGovernor}`);
    console.log(`  https://basescan.org/address/${addresses.DevioTimelock}`);
    console.log(`  https://basescan.org/address/${addresses.DevioStaking}`);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
