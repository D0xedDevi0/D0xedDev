export interface DevTool {
  id: string;
  name: string;
  description: string;
  category:
    | "framework"
    | "testing"
    | "wallet"
    | "api-sdk"
    | "monitoring"
    | "ai-ml"
    | "security";
  url: string;
  icon: string;
  tags: string[];
  baseL2Compatible: boolean;
}

export const TOOLS_DIRECTORY: DevTool[] = [
  // Frameworks
  {
    id: "hardhat",
    name: "Hardhat",
    description:
      "Ethereum development environment for professionals. Compile, test, deploy, and debug Solidity smart contracts with a rich plugin ecosystem.",
    category: "framework",
    url: "https://hardhat.org",
    icon: "⛏️",
    tags: ["solidity", "testing", "deployment", "typescript"],
    baseL2Compatible: true,
  },
  {
    id: "foundry",
    name: "Foundry",
    description:
      "Blazing-fast smart contract development toolkit written in Rust. Forge for testing, Cast for interactions, Anvil for local nodes.",
    category: "framework",
    url: "https://book.getfoundry.sh",
    icon: "🔨",
    tags: ["solidity", "rust", "fuzz-testing", "fast"],
    baseL2Compatible: true,
  },
  {
    id: "scaffold-eth",
    name: "Scaffold-ETH 2",
    description:
      "Full-stack dApp template with Next.js, RainbowKit, Wagmi, and Hardhat. Start building a dApp in minutes on Base.",
    category: "framework",
    url: "https://scaffoldeth.io",
    icon: "🏗️",
    tags: ["next.js", "wagmi", "rainbowkit", "dapp-template"],
    baseL2Compatible: true,
  },
  {
    id: "remix-ide",
    name: "Remix IDE",
    description:
      "Browser-based Solidity IDE. No setup required — write, compile, and deploy contracts directly in your browser.",
    category: "framework",
    url: "https://remix.ethereum.org",
    icon: "🔷",
    tags: ["solidity", "browser-ide", "beginner-friendly"],
    baseL2Compatible: true,
  },
  // Testing
  {
    id: "hardhat-testing",
    name: "Hardhat Testing (Mocha + Chai)",
    description:
      "Write unit and integration tests for Solidity contracts using JavaScript/TypeScript with Mocha and Chai. Built into the D0xedDev contracts suite.",
    category: "testing",
    url: "https://hardhat.org/hardhat-runner/docs/guides/test-contracts",
    icon: "🧪",
    tags: ["unit-testing", "mocha", "chai", "coverage"],
    baseL2Compatible: true,
  },
  {
    id: "foundry-fuzz",
    name: "Foundry Fuzz Testing",
    description:
      "Property-based fuzz testing for Solidity with Forge. Automatically generates random inputs to find edge cases in your contracts.",
    category: "testing",
    url: "https://book.getfoundry.sh/forge/fuzz-testing",
    icon: "🎲",
    tags: ["fuzz-testing", "property-based", "security"],
    baseL2Compatible: true,
  },
  {
    id: "slither",
    name: "Slither",
    description:
      "Static analysis tool for Solidity. Detects common vulnerabilities like reentrancy, integer overflow, and access control issues automatically.",
    category: "security",
    url: "https://github.com/crytic/slither",
    icon: "🐍",
    tags: ["static-analysis", "security", "audit"],
    baseL2Compatible: true,
  },
  {
    id: "mythril",
    name: "Mythril",
    description:
      "Security analysis tool for Ethereum smart contracts using symbolic execution, taint analysis, and control flow checking.",
    category: "security",
    url: "https://github.com/Consensys/mythril",
    icon: "🔮",
    tags: ["symbolic-execution", "security", "audit"],
    baseL2Compatible: true,
  },
  // Wallets
  {
    id: "metamask",
    name: "MetaMask",
    description:
      "The most popular Ethereum wallet and browser extension. Supports Base L2 natively and is the default wallet for most dApps.",
    category: "wallet",
    url: "https://metamask.io",
    icon: "🦊",
    tags: ["browser-extension", "mobile", "eip-1193"],
    baseL2Compatible: true,
  },
  {
    id: "coinbase-wallet",
    name: "Coinbase Wallet",
    description:
      "Self-custody wallet by Coinbase with native Base support. Integrates seamlessly with Coinbase CDP and the D0xedDev platform.",
    category: "wallet",
    url: "https://www.coinbase.com/wallet",
    icon: "🔵",
    tags: ["mobile", "browser-extension", "base-native"],
    baseL2Compatible: true,
  },
  {
    id: "rainbow",
    name: "Rainbow Wallet",
    description:
      "Beautiful and user-friendly Ethereum wallet with excellent Base L2 support and token swapping built in.",
    category: "wallet",
    url: "https://rainbow.me",
    icon: "🌈",
    tags: ["mobile", "defi", "ux-focused"],
    baseL2Compatible: true,
  },
  // APIs & SDKs
  {
    id: "ethers-js",
    name: "ethers.js v6",
    description:
      "Complete Ethereum library for JavaScript/TypeScript. Used throughout D0xedDev for wallet interactions, contract calls, and signing.",
    category: "api-sdk",
    url: "https://docs.ethers.org/v6",
    icon: "📦",
    tags: ["javascript", "typescript", "library", "wallets"],
    baseL2Compatible: true,
  },
  {
    id: "alchemy-sdk",
    name: "Alchemy SDK",
    description:
      "Supercharged ethers.js with Alchemy-specific APIs: NFT data, token balances, transaction history, and enhanced RPC methods.",
    category: "api-sdk",
    url: "https://docs.alchemy.com/reference/alchemy-sdk-quickstart",
    icon: "⚗️",
    tags: ["rpc", "nft", "enhanced-api", "typescript"],
    baseL2Compatible: true,
  },
  {
    id: "coinbase-cdp",
    name: "Coinbase CDP (Developer Platform)",
    description:
      "Coinbase Developer Platform provides server wallets, gasless transactions, and JWT auth for the D0xedDev x402 payment middleware.",
    category: "api-sdk",
    url: "https://docs.cdp.coinbase.com",
    icon: "🏦",
    tags: ["server-wallets", "gasless", "jwt", "cdp"],
    baseL2Compatible: true,
  },
  {
    id: "viem",
    name: "Viem",
    description:
      "TypeScript interface for Ethereum — lightweight, composable, and type-safe. A modern alternative to ethers.js used by Wagmi.",
    category: "api-sdk",
    url: "https://viem.sh",
    icon: "⚡",
    tags: ["typescript", "wagmi", "lightweight"],
    baseL2Compatible: true,
  },
  {
    id: "wagmi",
    name: "Wagmi",
    description:
      "React Hooks for Ethereum. Used with Scaffold-ETH for connecting wallets, reading contracts, and sending transactions in React.",
    category: "api-sdk",
    url: "https://wagmi.sh",
    icon: "🪝",
    tags: ["react", "hooks", "typescript", "wallets"],
    baseL2Compatible: true,
  },
  // Monitoring
  {
    id: "sentry",
    name: "Sentry",
    description:
      "Application monitoring and error tracking. Already integrated in D0xedDev frontend and backend for real-time error alerts.",
    category: "monitoring",
    url: "https://sentry.io",
    icon: "🔭",
    tags: ["error-tracking", "apm", "next.js", "express"],
    baseL2Compatible: true,
  },
  {
    id: "tenderly",
    name: "Tenderly",
    description:
      "Smart contract monitoring, simulation, and debugging platform. Simulate transactions, set alerts, and debug reverts with human-readable traces.",
    category: "monitoring",
    url: "https://tenderly.co",
    icon: "📊",
    tags: ["simulation", "debugging", "alerts", "traces"],
    baseL2Compatible: true,
  },
  {
    id: "basescan",
    name: "BaseScan Block Explorer",
    description:
      "Official Base L2 block explorer. Verify contracts, track transactions, read events, and monitor token transfers on Base Mainnet.",
    category: "monitoring",
    url: "https://basescan.org",
    icon: "🔍",
    tags: ["block-explorer", "contract-verification", "transactions"],
    baseL2Compatible: true,
  },
  // AI/ML
  {
    id: "scikit-learn",
    name: "scikit-learn",
    description:
      "Python ML library powering the D0xedDev scam detection pipeline. Used for feature engineering, model training, and evaluation.",
    category: "ai-ml",
    url: "https://scikit-learn.org",
    icon: "🤖",
    tags: ["python", "ml", "classification", "scikit"],
    baseL2Compatible: false,
  },
  {
    id: "lightgbm",
    name: "LightGBM",
    description:
      "Gradient boosting framework used as the primary model in the D0xedDev scam detector. Fast, accurate, and handles tabular on-chain features well.",
    category: "ai-ml",
    url: "https://lightgbm.readthedocs.io",
    icon: "💡",
    tags: ["python", "gradient-boosting", "ml", "tabular"],
    baseL2Compatible: false,
  },
  {
    id: "devio-ml-pipeline",
    name: "D0xedDev ML Pipeline",
    description:
      "The built-in scam detection ML pipeline in D0xedDev. Includes feature extraction, LightGBM training, and an HTTP inference server.",
    category: "ai-ml",
    url: "https://github.com/D0xedDevi0/D0XEDDEV/tree/main/ml",
    icon: "🔬",
    tags: ["scam-detection", "on-chain", "inference", "d0xeddev"],
    baseL2Compatible: true,
  },
  // Security
  {
    id: "ethernaut",
    name: "The Ethernaut",
    description:
      "Web3/Solidity war game by OpenZeppelin. Hack vulnerable smart contracts to level up your security skills — the inspiration for the Security quest.",
    category: "security",
    url: "https://ethernaut.openzeppelin.com",
    icon: "🏰",
    tags: ["challenges", "solidity", "security", "openzeppelin"],
    baseL2Compatible: false,
  },
  {
    id: "openzeppelin-contracts",
    name: "OpenZeppelin Contracts",
    description:
      "Battle-tested, audited Solidity contract library. D0xedDev contracts inherit from OZ for ERC-20, ERC-721, Ownable, AccessControl, and Governor.",
    category: "security",
    url: "https://docs.openzeppelin.com/contracts",
    icon: "🛡️",
    tags: ["erc20", "erc721", "ownable", "governor", "audited"],
    baseL2Compatible: true,
  },
];

export function getToolsByCategory(category: DevTool["category"]): DevTool[] {
  return TOOLS_DIRECTORY.filter((t) => t.category === category);
}

export function getBaseCompatibleTools(): DevTool[] {
  return TOOLS_DIRECTORY.filter((t) => t.baseL2Compatible);
}

export function getToolsByTag(tag: string): DevTool[] {
  return TOOLS_DIRECTORY.filter((t) => t.tags.includes(tag));
}
