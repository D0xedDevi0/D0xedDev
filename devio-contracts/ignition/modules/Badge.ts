import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

/**
 * DevioBadge (ERC-721) deployment. All constructor inputs are parameters with
 * sensible defaults so a bare deploy works and production can override them:
 *
 *   npx hardhat ignition deploy ignition/modules/Badge.ts --network base
 */
export default buildModule("Badge", (m) => {
  const name = m.getParameter<string>("name", "D0xedDev Badge");
  const symbol = m.getParameter<string>("symbol", "DBADGE");
  const maxSupply = m.getParameter<bigint>("maxSupply", 1000n);
  const mintPrice = m.getParameter<bigint>("mintPrice", 0n);
  const collectionURI = m.getParameter<string>("collectionURI", "ipfs://devio-badge/");

  const badge = m.contract("DevioBadge", [name, symbol, maxSupply, mintPrice, collectionURI]);
  return { badge };
});
