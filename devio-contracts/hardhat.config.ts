import type { HardhatUserConfig } from "hardhat/config";
import hardhatToolboxMochaEthers from "@nomicfoundation/hardhat-toolbox-mocha-ethers";
import dotenv from "dotenv";

dotenv.config({ path: "../.env" });

// NOTE: Etherscan/verify config intentionally lands in the Phase 4 (Ignition +
// deploy) PR. It is not needed to compile or test, and a wrong key here would
// fail Hardhat 3's config validation on every command.
const config: HardhatUserConfig = {
  plugins: [hardhatToolboxMochaEthers],
  solidity: {
    version: "0.8.26",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
      viaIR: true,
      evmVersion: "cancun",
    },
  },
  paths: {
    sources: "./contracts",
  },
  networks: {
    base: {
      type: "http",
      url: `https://base-mainnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY || ""}`,
      chainId: 8453,
      accounts: process.env.DEVIO_WALLET_KEY ? [process.env.DEVIO_WALLET_KEY] : [],
    },
    "base-sepolia": {
      type: "http",
      url: `https://base-sepolia.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY || ""}`,
      chainId: 84532,
      accounts: process.env.DEVIO_WALLET_KEY ? [process.env.DEVIO_WALLET_KEY] : [],
    },
  },
};

export default config;
