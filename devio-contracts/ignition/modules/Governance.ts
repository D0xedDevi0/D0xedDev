import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import { ZeroAddress } from "ethers";

/**
 * DAO governance deployment (replaces scripts/deploy-governor.js).
 *
 * Deploys DevioTimelock + DevioGovernor and wires the timelock roles:
 *  - grant PROPOSER + CANCELLER to the governor
 *  - open EXECUTOR to address(0) (anyone can execute)
 *  - renounce the deployer's DEFAULT_ADMIN once wiring is done (fully on-chain)
 *
 * `votesToken` (an ERC20Votes / IVotes token address) is a required parameter;
 * `minDelay` defaults to 48h:
 *
 *   npx hardhat ignition deploy ignition/modules/Governance.ts --network base \
 *     --parameters ignition/params/governance.base.json  # committed template — fill in the real votesToken address before deploying
 */
export default buildModule("Governance", (m) => {
  const deployer = m.getAccount(0);
  const votesToken = m.getParameter<string>("votesToken");
  const minDelay = m.getParameter<bigint>("minDelay", 172800n); // 48 hours

  // Timelock starts with the deployer as temporary admin and no proposers/executors.
  const timelock = m.contract("DevioTimelock", [minDelay, [], [], deployer]);
  const governor = m.contract("DevioGovernor", [votesToken, timelock]);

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
  // address(0) is the open-executor sentinel in OZ TimelockController.
  const grantExecutor = m.call(timelock, "grantRole", [executorRole, ZeroAddress], {
    id: "grantExecutor",
  });

  // Renounce the deployer's admin only after the roles above are granted.
  m.call(timelock, "renounceRole", [adminRole, deployer], {
    id: "renounceAdmin",
    after: [grantProposer, grantCanceller, grantExecutor],
  });

  return { timelock, governor };
});
