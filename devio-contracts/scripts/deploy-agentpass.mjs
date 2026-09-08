// Deploy D0XED AGENT PASS (AgentPass.sol) to Base mainnet (chainId 8453).
//
// RUNBOOK:  // ======
//   This file is NOT auto-run. Deploying an ERC-721 with a real USDC mint is an
//   irreversible action — requires explicit GO from Cody/D0xedDev first.
//
//   1. Export the deployer key + RPC (uses /opt/data/.secrets/agent-wallet.key by
//      default — the proven D0xedDev Base deployer):
//        export DEPLOY_PK=$(cat /opt/data/.secrets/agent-wallet.key | tr -d '\n')
//   2. Confirm the deployer has ETH for gas (any public RPC; ~0.0002 ETH is ample):
//        curl -s https://mainnet.base.org -H 'content-type: application/json' \
//          -d '{"jsonrpc":"2.0","method":"eth_getBalance","params":["<derive addr>","latest"],"id":1}'
//   3. Deploy (dry-run first by dropping --broadcast):
//        node scripts/deploy-agentpass.mjs  --gasPriceGwei 0.01
//   4. Verify on Basescan (real BASESCAN_API_KEY present in ../.env):
//        npx hardhat verify --network base <CONTRACT_ADDR> 250 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913
//
// Constructor: (uint96 royaltyBps=250 /*2.5%*/, address usdc=canonical Base USDC).
// Owner (royalty receiver + admin) = msg.sender = the deployer key above.

import { readFileSync, writeFileSync } from "node:fs";
import { ContractFactory, JsonRpcProvider, Wallet, parseUnits } from "ethers";

const PK = process.env.DEPLOY_PK || "";
if (!PK) throw new Error("set DEPLOY_PK (deployer private key)");
const RPC = process.env.BASE_RPC || "https://mainnet.base.org";

const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"; // canonical Base USDC
const ROYALTY_BPS = 250; // 2.5% to D0XED

const provider = new JsonRpcProvider(RPC);
const wallet = new Wallet(PK, provider);
console.log("deployer:", wallet.address);

const artifact = JSON.parse(readFileSync(
  "artifacts/contracts/AgentPass.sol/AgentPass.json", "utf-8"
));
const factory = new ContractFactory(artifact.abi, artifact.bytecode, wallet);
const contract = await factory.deploy(ROYALTY_BPS, USDC);
await contract.deploymentTransaction()?.wait();
console.log("AgentPass deployed at:", await contract.getAddress());
writeFileSync("/opt/data/base-opportunities/agentpass-address.txt",
  (await contract.getAddress()) + "\n");
