import dotenv from "dotenv";
dotenv.config({ path: "../.env" });

import "@nomicfoundation/hardhat-ethers";
import "@nomicfoundation/hardhat-verify";

export default {
  solidity: {
    version: "0.8.24",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
      viaIR: true,
      evmVersion: "cancun",
    },
  },
  networks: {
    base: {
      type: "http",
      url: `https://base-mainnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY || ""}`,
      chainId: 8453,
      accounts: process.env.DEVIO_WALLET_KEY ? [process.env.DEVIO_WALLET_KEY] : [],
    },
  },
  etherscan: {
    apiKey: process.env.BASESCAN_API_KEY || "",
    customChains: [
      {
        network: "base",
        chainId: 8453,
        urls: {
          apiURL: "https://api.basescan.org/v2/api",
          browserURL: "https://basescan.org",
        },
      }
    ]
  },
};
