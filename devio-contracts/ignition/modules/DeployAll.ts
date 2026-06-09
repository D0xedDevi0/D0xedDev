import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import { parseEther, ZeroAddress } from "ethers";

/**
 * Composite launch deployment (replaces scripts/deploy-all.js).
 *
 * Deploys, in one Ignition run, the full core stack with the freshly-deployed
 * DEVIO token wired into the dependents:
 *   1. DEVIO (+ the three team vesting schedules)
 *   2. DevioStaking            (DEVIO as the staked IERC20)
 *   3. DevioTimelock + DevioGovernor (DEVIO as the IVotes token) + role wiring
 *      (grant PROPOSER/CANCELLER to the governor, open EXECUTOR, renounce the
 *      deployer's DEFAULT_ADMIN).
 *
 *   npx hardhat ignition deploy ignition/modules/DeployAll.ts --network base \
 *     --parameters ignition/params/deploy-all.base.json
 *
 * The vesting wallets are required parameters; minDelay defaults to 48h.
 */
export default buildModule("DeployAll", (m) => {
  const owner = m.getAccount(0);
  const founderWallet = m.getParameter<string>("founderWallet");
  const coreDevWallet = m.getParameter<string>("coreDevWallet");
  const advisorWallet = m.getParameter<string>("advisorWallet");
  const minDelay = m.getParameter<bigint>("minDelay", 172800n); // 48 hours

  // ── 1. Token + vesting ──────────────────────────────────────────────────
  const devio = m.contract("DEVIO", [owner]);
  m.call(devio, "createVestingSchedule", [founderWallet, parseEther("100000000"), 1, 48], {
    id: "vestFounders",
  });
  m.call(devio, "createVestingSchedule", [coreDevWallet, parseEther("60000000"), 12, 48], {
    id: "vestCoreDevs",
  });
  m.call(devio, "createVestingSchedule", [advisorWallet, parseEther("40000000"), 0, 24], {
    id: "vestAdvisors",
  });

  // ── 2. Staking (DEVIO as the staked token) ──────────────────────────────
  const staking = m.contract("DevioStaking", [devio]);

  // ── 3. Governance (DEVIO as the IVotes token) + role wiring ─────────────
  const timelock = m.contract("DevioTimelock", [minDelay, [], [], owner]);
  const governor = m.contract("DevioGovernor", [devio, timelock]);

  const proposerRole = m.staticCall(timelock, "PROPOSER_ROLE");
  const cancellerRole = m.staticCall(timelock, "CANCELLER_ROLE");
  const executorRole = m.staticCall(timelock, "EXECUTOR_ROLE");
  const adminRole = m.staticCall(timelock, "DEFAULT_ADMIN_ROLE");

  const grantProposer = m.call(timelock, "grantRole", [proposerRole, governor], {
    id: "grantProposer",
  });
  const grantCanceller = m.call(timelock, "grantRole", [cancellerRole, governor], {
    id: "grantCanceller",
  });
  const grantExecutor = m.call(timelock, "grantRole", [executorRole, ZeroAddress], {
    id: "grantExecutor",
  });
  m.call(timelock, "renounceRole", [adminRole, owner], {
    id: "renounceAdmin",
    after: [grantProposer, grantCanceller, grantExecutor],
  });

  return { devio, staking, timelock, governor };
});
