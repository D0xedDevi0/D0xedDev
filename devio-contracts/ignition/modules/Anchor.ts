import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

/**
 * HandoffAnchor deployment (replaces scripts/deploy-anchor.js).
 *
 * The contract constructor takes `initialOwner`; the legacy script called
 * `.deploy()` with no args (a latent bug against the current constructor). The
 * owner defaults to the deployer account.
 *
 *   npx hardhat ignition deploy ignition/modules/Anchor.ts --network base
 */
export default buildModule("Anchor", (m) => {
  const owner = m.getAccount(0);
  const anchor = m.contract("HandoffAnchor", [owner]);
  return { anchor };
});
