import type { HardhatUserConfig } from "hardhat/config";
import hardhatToolboxMochaEthers from "@nomicfoundation/hardhat-toolbox-mocha-ethers";
import dotenv from "dotenv";

dotenv.config({ path: "../.env" });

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
      url: process.env.BASE_RPC_URL || `https://base-mainnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY || ""}`,
      chainId: 8453,
      accounts: process.env.DEVIO_WALLET_KEY ? [process.env.DEVIO_WALLET_KEY] : [],
    },
    "base-sepolia": {
      type: "http",
      url: `https://base-sepolia.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY || ""}`,
      chainId: 84532,
      accounts: process.env.DEVIO_WALLET_KEY ? [process.env.DEVIO_WALLET_KEY] : [],
    },
    "base-fork": {
      type: "http",
      url: "http://127.0.0.1:8555",
      chainId: 8453,
    },
  },
  // Hardhat 3 verify uses the Etherscan V2 multichain API (a single key covers
  // Base + Base Sepolia), so no customChains block is needed.
  verify: {
    etherscan: {
      apiKey: process.env.BASESCAN_API_KEY || "",
    },
  },
};

export default config;
