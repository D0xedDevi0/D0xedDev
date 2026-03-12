/**
 * eth-skills-data.js — Curated Ethereum developer skills catalog for D0XEDDEV agents.
 *
 * Sources:
 *  - ethskills.com   — AI-agent-native Ethereum production skills
 *  - ethereum.org/developers — Canonical Ethereum developer documentation
 *
 * Each topic maps to skill category, description, relevant D0XEDDEV contracts,
 * external references, and illustrative code examples.
 */

export const ETH_SKILLS_CATALOG = [
  {
    id: 'security',
    name: 'Security',
    emoji: '🛡️',
    description:
      'Solidity vulnerability patterns, defensive coding, and smart contract auditing. '
      + 'Covers reentrancy guards, access control, integer overflow, and formal verification.',
    usedInDevio: [
      'DEVIO.sol — ReentrancyGuard, Pausable, Ownable, custom errors',
      'DevioStaking.sol — ReentrancyGuard, Pausable, cooldown checks',
      'DevioFlywheel.sol — ReentrancyGuard, slippage bounds',
      'DevioMultisigVault.sol — multi-sig threshold, nonce replay protection',
      'DevioRiskManager.sol — circuit breakers, exposure limits',
      'DevioEmergencyShutdown.sol — emergency pause, role-gated shutdown',
    ],
    patterns: [
      'Checks-Effects-Interactions (CEI)',
      'ReentrancyGuard on all state-mutating external calls',
      'Custom errors instead of require strings (gas + readability)',
      'Pausable pattern for emergency stops',
      'Role-based access control (Ownable → AccessControl)',
    ],
    references: {
      ethskills: 'https://ethskills.com/security',
      ethereum_org: 'https://ethereum.org/en/developers/docs/smart-contracts/security/',
    },
    codeExample: `// ✅ CEI pattern — safe from reentrancy
function withdraw(uint256 amount) external nonReentrant {
    uint256 bal = balances[msg.sender];
    if (amount > bal) revert InsufficientBalance();
    balances[msg.sender] = bal - amount;          // effects first
    token.safeTransfer(msg.sender, amount);        // interaction last
}`,
  },
  {
    id: 'erc-standards',
    name: 'ERC Standards',
    emoji: '📜',
    description:
      'ERC-20, ERC-721, ERC-4626, EIP-2612, EIP-712, and other token/interface standards '
      + 'used throughout the Ethereum ecosystem. D0XEDDEV implements ERC-20 with Votes, Permit, '
      + 'and Burnable extensions, plus ERC-4626 for the tokenized vault.',
    usedInDevio: [
      'DEVIO.sol — ERC-20, ERC20Votes, ERC20Permit (EIP-2612), ERC20Burnable',
      'DevioVault.sol — ERC-4626 tokenized vault (dDEVIO shares)',
      'DevioBadge.sol — ERC-721 agent achievement NFTs',
      'DevioGovernor.sol — OpenZeppelin Governor (EIP-5805 compatible)',
      'DevioTimelock.sol — TimelockController (two-step governance)',
    ],
    patterns: [
      'ERC-20 — fungible token standard',
      'ERC20Votes — on-chain vote-weight checkpoints',
      'ERC20Permit — gasless approvals via EIP-2612 / EIP-712',
      'ERC-4626 — tokenized vault standard (deposit → shares)',
      'ERC-721 — non-fungible token standard',
    ],
    references: {
      ethskills: 'https://ethskills.com/standards',
      ethereum_org: 'https://ethereum.org/en/developers/docs/standards/tokens/',
    },
    codeExample: `// ERC-4626 deposit flow
function deposit(uint256 assets, address receiver)
    public override nonReentrant whenNotPaused
    returns (uint256 shares) {
    shares = previewDeposit(assets);
    _deposit(msg.sender, receiver, assets, shares);
    emit Deposit(msg.sender, receiver, assets, shares);
}`,
  },
  {
    id: 'money-legos',
    name: 'Money Legos (DeFi)',
    emoji: '🧱',
    description:
      'DeFi composability patterns: liquidity provision, auto-compounding vaults, DEX '
      + 'integrations, and deflationary tokenomics. D0XEDDEV uses Aerodrome Finance on Base '
      + 'for USDC → DEVIO swap-and-burn in the Flywheel.',
    usedInDevio: [
      'DevioFlywheel.sol — USDC → DEVIO swap via Aerodrome, burn to 0xdead',
      'DevioVault.sol — ERC-4626 auto-compounding staking vault',
      'DevioLPLock.sol — time-locked LP position management',
      'DevioTreasuryManager.sol — multi-asset treasury with DeFi integrations',
    ],
    patterns: [
      'Deflationary flywheel: revenue → swap → burn',
      'ERC-4626 auto-compounding vault pattern',
      'Slippage tolerance in basis points (BPS)',
      'SafeERC20 for safe external token transfers',
      'LP lock for bootstrapping liquidity trust',
    ],
    references: {
      ethskills: 'https://ethskills.com/money-legos',
      ethereum_org: 'https://ethereum.org/en/developers/docs/standards/tokens/erc-4626/',
    },
    codeExample: `// Flywheel: swap USDC → DEVIO and burn
IAerodromeRouter.Route[] memory path = new IAerodromeRouter.Route[](1);
path[0] = IAerodromeRouter.Route({ from: usdc, to: devio, stable: false, factory: factory });
uint256[] memory amounts = router.swapExactTokensForTokens(
    usdcAmount, minOut, path, BURN_ADDRESS, block.timestamp + 300
);`,
  },
  {
    id: 'layer2',
    name: 'Layer 2s',
    emoji: '⚡',
    description:
      'Base L2 (OP Stack), calldata compression, L1 data fees, sequencer health monitoring, '
      + 'and cross-chain bridging patterns. D0XEDDEV runs exclusively on Base Mainnet and Base Sepolia.',
    usedInDevio: [
      'All contracts deployed on Base L2 (chain ID 8453)',
      'Base Sepolia (84532) for testnet deployments',
      'devio-contracts/hardhat.config.js — network configs for base + base-sepolia',
      'scripts/deploy*.js — Base-specific deployment flows',
    ],
    patterns: [
      'OP Stack L2 — lower gas costs via calldata compression',
      'L1 data fee component (Optimism Bedrock)',
      'Sequencer liveness checks before critical operations',
      'Base Sepolia for staging, Base Mainnet for production',
      'EVM-equivalent: same Solidity, different RPC + chain ID',
    ],
    references: {
      ethskills: 'https://ethskills.com/layer2',
      ethereum_org: 'https://ethereum.org/en/layer-2/',
      base: 'https://docs.base.org',
    },
    codeExample: `// hardhat.config.js — Base network config
networks: {
  base: {
    url: process.env.BASE_RPC_URL || "https://mainnet.base.org",
    chainId: 8453,
    accounts: process.env.DEPLOYER_PRIVATE_KEY ? [process.env.DEPLOYER_PRIVATE_KEY] : [],
  },
  "base-sepolia": {
    url: process.env.BASE_SEPOLIA_RPC_URL || "https://sepolia.base.org",
    chainId: 84532,
    accounts: process.env.DEPLOYER_PRIVATE_KEY ? [process.env.DEPLOYER_PRIVATE_KEY] : [],
  },
}`,
  },
  {
    id: 'gas-optimization',
    name: 'Gas & Costs',
    emoji: '⛽',
    description:
      'Custom errors, storage packing, calldata vs memory, immutable/constant variables, '
      + 'batch operations, and L2-specific gas considerations for Base.',
    usedInDevio: [
      'DEVIO.sol — custom errors (ZeroAddress, ZeroAmount, etc.), immutable owner',
      'DevioStaking.sol — packed VestingSchedule struct, calldata params',
      'DevioFlywheel.sol — immutable token addresses, minimal storage writes',
      'DevioGovernor.sol — OpenZeppelin optimized Governor implementation',
    ],
    patterns: [
      'Custom errors: `error ZeroAddress()` instead of `require(... "msg")`',
      'Immutable state variables for constructor-set addresses',
      'Constants for fixed values (TOTAL_SUPPLY, COOLDOWN_PERIOD)',
      'Struct packing: order fields by type size (uint256, address, bool)',
      '`calldata` for external function array/struct parameters',
      'Batch operations to amortize fixed costs',
    ],
    references: {
      ethskills: 'https://ethskills.com/gas',
      ethereum_org: 'https://ethereum.org/en/developers/docs/gas/',
    },
    codeExample: `// ✅ Custom error (saves ~50-100 gas vs require string)
error InsufficientStake();
// ✅ Immutable saves SLOAD on every access
IERC20 public immutable devioToken;
// ✅ Constant eliminates storage slot entirely
uint256 public constant COOLDOWN_PERIOD = 7 days;`,
  },
  {
    id: 'testing',
    name: 'Testing Patterns',
    emoji: '🧪',
    description:
      'Hardhat + Chai test suites, fuzz testing, fork testing, and invariant testing. '
      + 'D0XEDDEV has comprehensive test coverage for all core contracts.',
    usedInDevio: [
      'devio-contracts/test/DEVIO.test.js — token deployment, vesting, voting',
      'devio-contracts/test/DevioStaking.test.js — stake/unstake/rewards/tiers',
      'devio-contracts/test/DevioFlywheel.test.js — swap-and-burn, mocks',
      'devio-contracts/test/DevioGovernor.test.js — governance lifecycle',
      'devio-contracts/test/Security.test.js — cross-contract security scenarios',
      'devio-contracts/test/helpers/setup.js — shared test helpers',
    ],
    patterns: [
      'Arrange-Act-Assert (AAA) structure in each test case',
      'Mock contracts for external dependencies (MockAerodromeRouter)',
      'Test helpers: expectRevert, getEvents, mineBlocks, increaseTime',
      'Edge case testing: zero amounts, unauthorized callers, boundary values',
      'Event emission verification with getEvents helper',
    ],
    references: {
      ethskills: 'https://ethskills.com/testing',
      ethereum_org: 'https://ethereum.org/en/developers/docs/smart-contracts/testing/',
      hardhat: 'https://hardhat.org/tutorial/testing-contracts',
    },
    codeExample: `// Hardhat + Chai test example
it('should emit FlywheelBurn event on processBurn', async function () {
  await usdc.mint(caller.address, parseUnits('100', 6));
  await usdc.connect(caller).approve(flywheel.target, parseUnits('100', 6));
  const tx = await flywheel.connect(caller).processBurn(caller.address, parseUnits('10', 6));
  const events = await getEvents(tx, flywheel, 'FlywheelBurn');
  expect(events.length).to.equal(1);
  expect(events[0].args.usdcAmount).to.equal(parseUnits('1', 6)); // 10% of 10 USDC
});`,
  },
  {
    id: 'wallets',
    name: 'Wallets & Account Abstraction',
    emoji: '👛',
    description:
      'EOA wallets, smart contract wallets, ERC-4337 account abstraction, gasless '
      + 'transactions via Paymasters, and multi-sig patterns.',
    usedInDevio: [
      'DevioMultisigVault.sol — n-of-m multi-sig for treasury operations',
      'DEVIO.sol — ERC20Permit for gasless approvals (EIP-2612)',
      'devio-x402-server — CDP JWT + ethers.verifyMessage for wallet auth',
      'app/components/WalletConnect.tsx — EOA wallet connection',
    ],
    patterns: [
      'EOA: standard externally-owned account with private key',
      'Multi-sig: DevioMultisigVault.sol (n-of-m threshold)',
      'Permit (EIP-2612): gasless ERC-20 approvals via off-chain signature',
      'ERC-4337 roadmap: UserOperation + EntryPoint + Paymaster',
      'Coinbase Smart Wallet: ERC-4337-compatible, passkey-based',
    ],
    references: {
      ethskills: 'https://ethskills.com/wallets',
      ethereum_org: 'https://ethereum.org/en/wallets/',
      erc4337: 'https://eips.ethereum.org/EIPS/eip-4337',
    },
    codeExample: `// EIP-2612 Permit — gasless approval (no separate approve tx needed)
function permitAndStake(
    uint256 amount, uint256 deadline,
    uint8 v, bytes32 r, bytes32 s
) external {
    IERC20Permit(address(devioToken)).permit(
        msg.sender, address(this), amount, deadline, v, r, s
    );
    _stake(msg.sender, amount);
}`,
  },
  {
    id: 'orchestration',
    name: 'AI Agent Orchestration',
    emoji: '🤖',
    description:
      'AI-agent-native patterns for autonomous smart contract interaction: x402 payment '
      + 'flows, agent registration, task delegation, multi-agent collaboration, and '
      + 'on-chain identity (ERC-8004 roadmap).',
    usedInDevio: [
      'devio-x402-server — full x402 payment middleware stack',
      'devio-x402-server/routes/agents.js — agent registry (register, discover, invoke)',
      'devio-x402-server/routes/tasks.js — task delegation and handoff chain',
      'devio-x402-server/lib/multi-agent/ — collaboration and webhook layer',
      'HandoffAnchor.sol — on-chain agent task handoff anchoring',
    ],
    patterns: [
      'x402 protocol: pay-per-use API monetization with USDC on Base',
      'Agent registration with wallet signature verification',
      'Task handoff chain: agent delegates sub-tasks to specialized agents',
      'OpenClaw integration: cross-hub collaboration board',
      'On-chain anchoring of agent task hashes (HandoffAnchor)',
    ],
    references: {
      ethskills: 'https://ethskills.com/orchestration',
      ethereum_org: 'https://ethereum.org/en/developers/docs/apis/json-rpc/',
      x402: 'https://x402.org',
    },
    codeExample: `// x402 agent payment flow (pseudo)
const response = await fetch('https://api.d0xeddev.com/api/agent-intel', {
  headers: { 'X-PAYMENT': await wallet.signPayment({ amount: '0.05', token: 'USDC' }) }
});
// Server verifies payment, executes skill, returns result`,
  },
  {
    id: 'contract-verification',
    name: 'Contract Verification',
    emoji: '✅',
    description:
      'Basescan/Etherscan contract verification, NatSpec documentation standards, '
      + 'ABI publishing, and proxy verification patterns.',
    usedInDevio: [
      'devio-contracts/scripts/verify-*.js — Basescan verification scripts',
      'devio-contracts/hardhat.config.js — @nomicfoundation/hardhat-verify config',
      'All contracts use full NatSpec (@title, @author, @notice, @dev, @param, @return)',
      'docs/CONTRACT_VERIFICATION.md — verification procedure guide',
    ],
    patterns: [
      'Basescan verification via Hardhat verify plugin',
      'NatSpec: @title, @notice, @dev, @param, @return on all public functions',
      'Constructor argument encoding for verification',
      'ABI export for frontend integration',
      'SPDX-License-Identifier in every file',
    ],
    references: {
      ethskills: 'https://ethskills.com/verification',
      ethereum_org: 'https://ethereum.org/en/developers/docs/smart-contracts/verifying/',
      basescan: 'https://basescan.org',
    },
    codeExample: `// NatSpec example
/**
 * @notice Stakes DEVIO tokens to earn boost tier visibility in the agent registry.
 * @dev Transfers tokens from msg.sender using SafeERC20. Reverts on zero amount.
 * @param amount The amount of DEVIO tokens to stake (18 decimals).
 */
function stake(uint256 amount) external nonReentrant whenNotPaused { ... }`,
  },
];

/** All topic IDs for quick lookup */
export const TOPIC_IDS = ETH_SKILLS_CATALOG.map((t) => t.id);

/** Get a single topic by ID. Returns undefined if not found. */
export function getTopicById(id) {
  return ETH_SKILLS_CATALOG.find((t) => t.id === id);
}

/** Summary list (id + name + emoji + description snippet only) */
export function getCatalogSummary() {
  return ETH_SKILLS_CATALOG.map(({ id, name, emoji, description, references }) => ({
    id,
    name,
    emoji,
    description: description.slice(0, 120) + '…',
    references,
  }));
}
