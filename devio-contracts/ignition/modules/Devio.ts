import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import { parseEther } from "ethers";

/**
 * Devio token deployment (replaces scripts/deploy-devio.js).
 *
 * Deploys the $DEVIO ERC-20 (full 1B supply minted to the owner) and creates the
 * three team vesting schedules. The token owner defaults to the deployer account;
 * the vesting beneficiaries are required parameters so production deploys point at
 * the real founder/core-dev/advisor wallets:
 *
 *   npx hardhat ignition deploy ignition/modules/Devio.ts --network base \
 *     --parameters ignition/params/devio.base.json
 *
 * where `ignition/params/devio.base.json` is a committed template — fill in real
 * addresses for Devio.founderWallet / coreDevWallet / advisorWallet before deploying.
 */
export default buildModule("Devio", (m) => {
  const owner = m.getAccount(0);
  const founderWallet = m.getParameter<string>("founderWallet");
  const coreDevWallet = m.getParameter<string>("coreDevWallet");
  const advisorWallet = m.getParameter<string>("advisorWallet");

  const devio = m.contract("DEVIO", [owner]);

  // Founders: 100M — 4-year vesting, 1-month cliff
  m.call(devio, "createVestingSchedule", [founderWallet, parseEther("100000000"), 1, 48], {
    id: "vestFounders",
  });
  // Core Devs: 60M — 4-year vesting, 12-month cliff
  m.call(devio, "createVestingSchedule", [coreDevWallet, parseEther("60000000"), 12, 48], {
    id: "vestCoreDevs",
  });
  // Advisors: 40M — 2-year vesting, no cliff
  m.call(devio, "createVestingSchedule", [advisorWallet, parseEther("40000000"), 0, 24], {
    id: "vestAdvisors",
  });

  return { devio };
});
