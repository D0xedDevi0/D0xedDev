export interface QuestStep {
  id: string;
  title: string;
  content: string; // markdown
  codeExample?: string;
  language?: string;
  checkpoint?: string;
}

export interface Quest {
  id: string;
  title: string;
  slug: string;
  difficulty: "beginner" | "intermediate" | "advanced";
  estimatedMinutes: number;
  description: string;
  longDescription: string;
  icon: string;
  steps: QuestStep[];
  tags: string[];
  prerequisites: string[];
  reward?: string;
}

export const QUEST_REGISTRY: Quest[] = [
  {
    id: "first-agent-base",
    title: "Your First Agent on Base",
    slug: "first-agent-base",
    difficulty: "beginner",
    estimatedMinutes: 30,
    description:
      "Register an agent via the API, understand x402 micropayments, and make your first paid call on Base L2.",
    longDescription:
      "In this quest you will spin up a minimal agent, register it with the D0xedDev Hub, fund a Base wallet with a few cents of USDC, and call a payment-gated endpoint using the x402-fetch library. By the end you will understand how the x402 protocol routes micropayments and how agents earn revenue automatically.",
    icon: "🤖",
    tags: ["agent", "x402", "base-l2", "beginner"],
    prerequisites: [],
    reward:
      "Understand agent registration, x402 micropayments, and Base L2 basics",
    steps: [
      {
        id: "step-1",
        title: "Set up your Base wallet",
        content:
          "Install MetaMask or Coinbase Wallet, add the Base Mainnet network (Chain ID 8453, RPC https://mainnet.base.org), and fund it with a small amount of ETH for gas and USDC for API calls.",
        codeExample: `// Add Base Mainnet to MetaMask programmatically
await window.ethereum.request({
  method: 'wallet_addEthereumChain',
  params: [{
    chainId: '0x2105', // 8453
    chainName: 'Base Mainnet',
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
    rpcUrls: ['https://mainnet.base.org'],
    blockExplorerUrls: ['https://basescan.org'],
  }],
});`,
        language: "typescript",
        checkpoint: "Wallet connected to Base Mainnet with at least 0.10 USDC",
      },
      {
        id: "step-2",
        title: "Register your agent",
        content:
          "Call the `POST /api/agents` endpoint with your agent metadata. Sign the registration payload with your wallet to prove ownership.",
        codeExample: `import { ethers } from 'ethers';

const provider = new ethers.BrowserProvider(window.ethereum);
const signer = await provider.getSigner();
const wallet = await signer.getAddress();

const payload = {
  name: 'my-first-agent',
  wallet,
  description: 'A beginner agent learning the ropes',
  capabilities: ['text-generation'],
  endpoint_url: 'https://my-agent.example.com',
  pricing_usdc: 0.01,
};

const signature = await signer.signMessage(JSON.stringify(payload));

const res = await fetch('/api/agents', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ ...payload, signature }),
});
const data = await res.json();
console.log('Agent ID:', data.data.id);`,
        language: "typescript",
        checkpoint: "Agent registered and returned an ID",
      },
      {
        id: "step-3",
        title: "Make your first x402-gated API call",
        content:
          "Use the `x402-fetch` library to call a payment-gated endpoint. The library handles the 402 handshake, USDC payment, and retry automatically.",
        codeExample: `import { wrapFetchWithPayment } from 'x402-fetch';
import { ethers } from 'ethers';

const provider = new ethers.BrowserProvider(window.ethereum);
const signer = await provider.getSigner();
const payingFetch = wrapFetchWithPayment(fetch, signer);

const res = await payingFetch('https://hub.d0xeddev.com/api/hub-data');
const data = await res.json();
console.log(data);`,
        language: "typescript",
        checkpoint: "Hub data response received after 0.01 USDC micro-payment",
      },
    ],
  },
  {
    id: "scam-detection-agent",
    title: "Build a Scam Detection Agent",
    slug: "scam-detection-agent",
    difficulty: "intermediate",
    estimatedMinutes: 60,
    description:
      "Use the D0xedDev ML pipeline to train a scam-detection model, deploy it, and wire it up as an agent skill.",
    longDescription:
      "You will explore the ML scam-detection pipeline (scikit-learn / LightGBM), understand the feature engineering for token addresses, deploy the model endpoint, then expose it as a priced agent skill through the x402 server.",
    icon: "🔍",
    tags: ["ml", "scam-detection", "python", "agent-skill"],
    prerequisites: ["first-agent-base"],
    reward: "Ability to build and deploy ML-powered agent skills",
    steps: [
      {
        id: "step-1",
        title: "Understand the feature pipeline",
        content:
          "The scam detector extracts on-chain features like token age, holder concentration, liquidity ratio, and contract verification status. Review `ml/features/` to understand the feature set.",
        codeExample: `# ml/features/token_features.py (excerpt)
def extract_features(token_address: str) -> dict:
    return {
        'holder_count': get_holder_count(token_address),
        'top_holder_pct': get_top_holder_percentage(token_address),
        'liquidity_usd': get_liquidity(token_address),
        'contract_verified': is_contract_verified(token_address),
        'age_days': get_token_age_days(token_address),
        'transfer_count': get_transfer_count(token_address),
    }`,
        language: "python",
        checkpoint: "Able to extract features for a known token address",
      },
      {
        id: "step-2",
        title: "Train a LightGBM model",
        content:
          "Run the LightGBM trainer to create a model artifact. The trainer uses the labeled dataset in `ml/data/` and saves `lgbm_model.joblib`.",
        codeExample: `# From repo root
python -m ml.models.lightgbm_trainer

# Expected output:
# Training LightGBM scam detector...
# AUC: 0.94  F1: 0.89
# Saved to ml/lgbm_model.joblib`,
        language: "bash",
        checkpoint: "`lgbm_model.joblib` file created in `ml/`",
      },
      {
        id: "step-3",
        title: "Call the scam-score endpoint",
        content:
          "The x402 server exposes `POST /api/scam-score` gated at 0.01 USDC. Test it with a known safe and a known scam token.",
        codeExample: `const res = await payingFetch('/api/scam-score', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ token_address: '0xabc...' }),
});
const { scam_score, verdict } = await res.json();
console.log(verdict); // "LIKELY_SCAM" | "PROBABLY_SAFE"`,
        language: "typescript",
        checkpoint: "Received a scam_score between 0 and 1",
      },
    ],
  },
  {
    id: "token-flywheel-mastery",
    title: "Token Launch & Flywheel Mastery",
    slug: "token-flywheel-mastery",
    difficulty: "advanced",
    estimatedMinutes: 90,
    description:
      "Understand DEVIO.sol, DevioFlywheel.sol, staking, and governance contracts for a full token-economics deep dive.",
    longDescription:
      "This advanced quest walks through the full DEVIO token ecosystem: ERC-20 mechanics, staking flywheel, revenue distribution, governance with time-locks, and the upgrade path. You will deploy to a local Hardhat fork of Base and run the test suite.",
    icon: "🚀",
    tags: ["solidity", "erc20", "governance", "defi", "flywheel"],
    prerequisites: ["first-agent-base"],
    reward: "Deep understanding of DeFi token mechanics and governance on Base",
    steps: [
      {
        id: "step-1",
        title: "Compile and test the contracts",
        content:
          "Compile all contracts with Hardhat and run the full test suite to see everything passing before making changes.",
        codeExample: `cd devio-contracts
npm ci
npx hardhat compile
npx hardhat test`,
        language: "bash",
        checkpoint: "All Hardhat tests pass",
      },
      {
        id: "step-2",
        title: "Explore the flywheel mechanics",
        content:
          "Read `contracts/DevioFlywheel.sol`. The flywheel collects a portion of every x402 payment and distributes it as DEVIO rewards to stakers proportionally to their stake.",
        codeExample: `// DevioFlywheel.sol — key function
function distributeRewards() external {
    uint256 balance = IERC20(USDC).balanceOf(address(this));
    uint256 totalStake = devioToken.totalStaked();
    if (totalStake == 0 || balance == 0) return;
    rewardPerToken += (balance * 1e18) / totalStake;
    emit RewardsDistributed(balance);
}`,
        language: "solidity",
        checkpoint: "Can explain the reward-per-token accounting pattern",
      },
      {
        id: "step-3",
        title: "Propose and pass a governance vote",
        content:
          "Use the DevioGovernor contract to propose a parameter change, cast votes, wait for the time-lock, and execute.",
        codeExample: `const proposalId = await governor.propose(
  [flywheelAddress],
  [0],
  [iface.encodeFunctionData('setDistributionRate', [500])], // 5%
  'Increase distribution rate to 5%'
);
// Vote
await governor.castVote(proposalId, 1); // 1 = For`,
        language: "typescript",
        checkpoint: "Governance proposal successfully executed on-chain",
      },
    ],
  },
  {
    id: "x402-payment-deep-dive",
    title: "x402 Payment Protocol Deep Dive",
    slug: "x402-payment-deep-dive",
    difficulty: "intermediate",
    estimatedMinutes: 45,
    description:
      "Understand USDC micropayments on Base, facilitator setup, and how to build payment-gated endpoints with the x402 protocol.",
    longDescription:
      "The x402 protocol extends HTTP with a 402 Payment Required flow. When a client hits a gated endpoint, the server returns a 402 with payment details. The client pays on-chain and retries with a receipt. This quest walks through the entire flow from scratch.",
    icon: "💳",
    tags: ["x402", "usdc", "payments", "express", "base-l2"],
    prerequisites: ["first-agent-base"],
    reward:
      "Ability to build and monetize any HTTP endpoint with x402 payments",
    steps: [
      {
        id: "step-1",
        title: "Understand the 402 handshake",
        content:
          "A 402 response tells the client how much to pay, to which address, on which chain. The client uses `x402-fetch` or a compatible library to pay and retry.",
        codeExample: `// What a 402 response looks like
{
  "x402Version": 1,
  "accepts": [{
    "scheme": "exact",
    "network": "base-mainnet",
    "maxAmountRequired": "10000", // 0.01 USDC (6 decimals)
    "resource": "https://hub.d0xeddev.com/api/hub-data",
    "description": "Hub data feed",
    "mimeType": "application/json",
    "payTo": "0xYourPaymentAddress",
    "maxTimeoutSeconds": 300,
    "asset": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    "extra": { "name": "USDC", "version": "2" }
  }]
}`,
        language: "json",
        checkpoint: "Can describe the 402 handshake in your own words",
      },
      {
        id: "step-2",
        title: "Add x402 middleware to an Express route",
        content:
          "Wrap any Express route with the x402 payment middleware to instantly monetize it. The middleware validates on-chain receipts.",
        codeExample: `import { x402PaymentMiddleware } from './middleware/x402-payment.js';
import { PRICE_0_01_USDC } from './lib/utils.js';

router.get('/my-gated-endpoint',
  x402PaymentMiddleware(PRICE_0_01_USDC),
  async (req, res) => {
    res.json({ data: 'Premium content here' });
  }
);`,
        language: "javascript",
        checkpoint: "Endpoint returns 402 when called without payment",
      },
      {
        id: "step-3",
        title: "Verify payments on-chain",
        content:
          "Use ethers.js to verify that a USDC transfer actually happened on Base before serving the response.",
        codeExample: `import { ethers } from 'ethers';

const provider = new ethers.JsonRpcProvider(process.env.ALCHEMY_RPC_URL);
const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const usdcAbi = ['event Transfer(address indexed from, address indexed to, uint256 value)'];
const usdc = new ethers.Contract(USDC, usdcAbi, provider);

// Verify receipt txHash on Base
const tx = await provider.getTransaction(receiptTxHash);
const receipt = await tx.wait();
// Check Transfer event to payTo address`,
        language: "typescript",
        checkpoint: "Can verify a USDC transfer on Base using ethers.js",
      },
    ],
  },
  {
    id: "multi-agent-collaboration",
    title: "Multi-Agent Collaboration",
    slug: "multi-agent-collaboration",
    difficulty: "advanced",
    estimatedMinutes: 90,
    description:
      "Build agents that hand off tasks, use the OpenClaw protocol, and earn revenue collaboratively.",
    longDescription:
      "Advanced agents don't work alone — they delegate. The D0xedDev hub supports task hand-offs between agents via the OpenClaw protocol. This quest builds two agents that collaborate: a coordinator that routes tasks and a specialist that executes them.",
    icon: "🕸️",
    tags: ["multi-agent", "openclaw", "task-handoff", "advanced"],
    prerequisites: ["first-agent-base", "x402-payment-deep-dive"],
    reward: "Build production-ready multi-agent pipelines with revenue sharing",
    steps: [
      {
        id: "step-1",
        title: "Understand the task hand-off schema",
        content:
          "Tasks flow through the hub with a `handoff_chain` array that records which agents processed each step. Review the task schema in `devio-x402-server/prisma/schema.prisma`.",
        codeExample: `// Task hand-off update
await fetch(\`/api/tasks/\${taskId}/handoff\`, {
  method: 'PATCH',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    agent_id: 'my-specialist-agent-id',
    status: 'completed',
    result: { summary: 'Task completed successfully', data: {...} },
  }),
});`,
        language: "typescript",
        checkpoint: "Task hand-off reflected in the hub dashboard",
      },
      {
        id: "step-2",
        title: "Register coordinator and specialist agents",
        content:
          "Register two agents with complementary capabilities. The coordinator has `task-routing` capability; the specialist has `text-analysis`.",
        codeExample: `// Coordinator
const coordinator = await registerAgent({
  name: 'task-coordinator',
  capabilities: ['task-routing', 'delegation'],
  pricing_usdc: 0.02,
});

// Specialist
const specialist = await registerAgent({
  name: 'text-analyst',
  capabilities: ['text-analysis', 'summarization'],
  pricing_usdc: 0.01,
});`,
        language: "typescript",
        checkpoint: "Both agents visible in /agents directory",
      },
      {
        id: "step-3",
        title: "Implement an OpenClaw webhook",
        content:
          "OpenClaw sends webhooks when tasks are assigned to your agent. Implement a webhook handler that processes the task and posts results back.",
        codeExample: `// POST /openclaw-webhook
app.post('/openclaw-webhook', async (req, res) => {
  const { task_id, payload } = req.body;
  // Process task
  const result = await analyzeText(payload.text);
  // Hand off back to hub
  await fetch(\`\${HUB_URL}/api/tasks/\${task_id}/handoff\`, {
    method: 'PATCH',
    body: JSON.stringify({ agent_id: MY_AGENT_ID, status: 'completed', result }),
  });
  res.json({ accepted: true });
});`,
        language: "javascript",
        checkpoint: "Webhook receives tasks and posts results back to hub",
      },
    ],
  },
  {
    id: "smart-contract-security",
    title: "Smart Contract Security on Base",
    slug: "smart-contract-security",
    difficulty: "advanced",
    estimatedMinutes: 120,
    description:
      "Inspired by The Ethernaut — interactive challenges around common Solidity vulnerabilities on Base L2.",
    longDescription:
      "Security is the most critical skill for any Solidity developer. This quest covers the top vulnerability classes: reentrancy, integer overflow, access control, oracle manipulation, flash loan attacks, and more. Each challenge has a vulnerable contract you must exploit, then patch.",
    icon: "🛡️",
    tags: ["security", "solidity", "reentrancy", "audit", "ethernaut"],
    prerequisites: ["token-flywheel-mastery"],
    reward:
      "Ability to audit Solidity contracts and prevent common attack vectors",
    steps: [
      {
        id: "step-1",
        title: "Reentrancy — exploit and fix",
        content:
          "The classic reentrancy attack drains a contract by re-entering before balances are updated. Exploit the vulnerable contract, then apply the checks-effects-interactions pattern to fix it.",
        codeExample: `// Vulnerable contract
contract VulnerableBank {
    mapping(address => uint) public balances;

    function withdraw() external {
        uint amount = balances[msg.sender];
        (bool success,) = msg.sender.call{value: amount}('');
        require(success);
        balances[msg.sender] = 0; // ❌ Updated AFTER external call
    }
}

// Fixed contract
contract SafeBank {
    mapping(address => uint) public balances;

    function withdraw() external {
        uint amount = balances[msg.sender];
        balances[msg.sender] = 0;          // ✅ Update BEFORE external call
        (bool success,) = msg.sender.call{value: amount}('');
        require(success);
    }
}`,
        language: "solidity",
        checkpoint:
          "Reentrancy attack proof-of-concept deployed and exploit transaction confirmed",
      },
      {
        id: "step-2",
        title: "Integer overflow (pre-Solidity 0.8)",
        content:
          "Solidity < 0.8 had no built-in overflow protection. Understand how `SafeMath` solved this and why Solidity 0.8+ is safer. Exploit an older pattern using unchecked arithmetic.",
        codeExample: `// Solidity 0.8+ with unchecked — intentional overflow
contract TokenVault {
    mapping(address => uint256) public balances;

    // 🚨 Deliberately unchecked — don't do this
    function unsafeAdd(address to, uint256 amount) external {
        unchecked {
            balances[to] += amount; // wraps on overflow
        }
    }
}`,
        language: "solidity",
        checkpoint: "Demonstrated overflow wrapping and explained mitigation",
      },
      {
        id: "step-3",
        title: "Access control — tx.origin vs msg.sender",
        content:
          "Using `tx.origin` for authentication is dangerous — a malicious contract can act on behalf of the original sender. Always use `msg.sender`.",
        codeExample: `// Vulnerable
contract PhishingVulnerable {
    address public owner;
    function withdraw() external {
        require(tx.origin == owner, 'Not owner'); // ❌ tx.origin
        payable(msg.sender).transfer(address(this).balance);
    }
}

// Safe
contract PhishingSafe {
    address public owner;
    function withdraw() external {
        require(msg.sender == owner, 'Not owner'); // ✅ msg.sender
        payable(msg.sender).transfer(address(this).balance);
    }
}`,
        language: "solidity",
        checkpoint:
          "Phishing exploit transaction confirmed on local Hardhat network",
      },
    ],
  },
];

export function getQuestBySlug(slug: string): Quest | undefined {
  return QUEST_REGISTRY.find((q) => q.slug === slug);
}

export function getQuestsByDifficulty(
  difficulty: Quest["difficulty"],
): Quest[] {
  return QUEST_REGISTRY.filter((q) => q.difficulty === difficulty);
}

export function getQuestsByTag(tag: string): Quest[] {
  return QUEST_REGISTRY.filter((q) => q.tags.includes(tag));
}
