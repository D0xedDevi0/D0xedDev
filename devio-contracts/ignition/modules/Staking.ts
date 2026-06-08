import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

/**
 * DevioStaking deployment (replaces scripts/deploy-staking.js).
 *
 * Points at an already-deployed $DEVIO token, supplied via the required
 * `devioToken` parameter:
 *
 *   npx hardhat ignition deploy ignition/modules/Staking.ts --network base \
 *     --parameters ignition/params/staking.base.json   # committed template — fill in the real devioToken address before deploying
 */
export default buildModule("Staking", (m) => {
  const devioToken = m.getParameter<string>("devioToken");
  const staking = m.contract("DevioStaking", [devioToken]);
  return { staking };
});
