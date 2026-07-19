import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

/**
 * D0xedDev "D0xed Dev" identity-mint deployment.
 *
 * Constructor:
 *   (uint256 maxSupply, uint256 mintPrice, uint256 maxPerTx,
 *    string baseURI, uint96 royaltyBps)
 *
 * Override any parameter at the command line, e.g.:
 *   npx hardhat ignition deploy ignition/modules/D0xedDev.ts \
 *     --network base-sepolia \
 *     --parameters '{ "maxSupply": "10000", "baseURI": "ipfs://YOUR_CID/" }'
 *
 * Mint starts INACTIVE (mintActive=false) — flip it on post-deploy via
 * setMintConfig(...). Royalty receiver defaults to the deployer account.
 */
export default buildModule("D0xedDev", (m) => {
  const owner = m.getAccount(0);

  const maxSupply = m.getParameter("maxSupply", 10_000n);
  const mintPrice = m.getParameter("mintPrice", 0n); // free community mint by default
  const maxPerTx = m.getParameter("maxPerTx", 50n);
  const baseURI = m.getParameter("baseURI", "ipfs://REPLACE_WITH_CID/");
  const royaltyBps = m.getParameter("royaltyBps", 500n); // 5%

  const d0xedDev = m.contract("D0xedDev", [
    maxSupply,
    mintPrice,
    maxPerTx,
    baseURI,
    royaltyBps,
  ]);

  return { d0xedDev };
});
