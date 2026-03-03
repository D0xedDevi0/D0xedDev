import dotenv from "dotenv";
dotenv.config({ path: "../.env" });

import "@nomicfoundation/hardhat-ethers";
import "@nomicfoundation/hardhat-verify";

/** @type import('hardhat/config').HardhatUserConfig */
export default {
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
    artifacts: "./artifacts",
    cache: "./cache",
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
  etherscan: {
    apiKey: {
      base: process.env.BASESCAN_API_KEY || "",
      "base-sepolia": process.env.BASESCAN_API_KEY || "",
    },
    customChains: [
      {
        network: "base",
        chainId: 8453,
        urls: {
          apiURL: "https://api.basescan.org/api",
          browserURL: "https://basescan.org",
        },
      },
      {
        network: "base-sepolia",
        chainId: 84532,
        urls: {
          apiURL: "https://api-sepolia.basescan.org/api",
          browserURL: "https://sepolia.basescan.org",
        },
      },
    ],
  },
};
