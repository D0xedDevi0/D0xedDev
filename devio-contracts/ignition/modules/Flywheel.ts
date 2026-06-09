import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

/**
 * DevioFlywheel deployment (replaces scripts/deploy-flywheel.js).
 *
 * Points at an existing $DEVIO token and the external Aerodrome router/factory +
 * USDC. The non-token addresses default to their Base mainnet values; override
 * via parameters for other networks:
 *
 *   npx hardhat ignition deploy ignition/modules/Flywheel.ts --network base \
 *     --parameters ignition/params/flywheel.base.json  # { "Flywheel": { "devioToken": "0x..." } }
 *
 * NOTE: unlike the devio/anchor/badge/staking/governance modules, this one is
 * only review-validated for mainnet use — the CI dry-run exercises it against
 * mock token/router/factory addresses. The constructor null-checks every address
 * and bounds burnPercentageBps to (0, 10000], but it doesn't require the external
 * token/router/factory to be live contracts, so the dry-run can use mocks/EOAs.
 */

// Base mainnet defaults (see scripts/deploy-flywheel.js).
const USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const AERODROME_ROUTER = "0xcF77a3Ba9A5CA399B7c97c74d54e5b1Beb874E43";
const AERODROME_FACTORY = "0x420DD381b31aEf6683db6B902084cB0FFECe40Da";

export default buildModule("Flywheel", (m) => {
  const devioToken = m.getParameter<string>("devioToken");
  const usdc = m.getParameter<string>("usdc", USDC_BASE);
  const aerodromeRouter = m.getParameter<string>("aerodromeRouter", AERODROME_ROUTER);
  const aerodromeFactory = m.getParameter<string>("aerodromeFactory", AERODROME_FACTORY);
  const burnPercentageBps = m.getParameter<bigint>("burnPercentageBps", 1000n);

  const flywheel = m.contract("DevioFlywheel", [
    devioToken,
    usdc,
    aerodromeRouter,
    aerodromeFactory,
    burnPercentageBps,
  ]);

  return { flywheel };
});
