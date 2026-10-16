import { createPublicClient, http, parseAbi } from "viem";
import { base } from "viem/chains";
import { config } from "./config.js";

const loopersAbi = parseAbi([
  "function name() view returns (string)",
  "function balanceOf(address) view returns (uint256)",
  "function totalSupply() view returns (uint256)",
  "function ownerOf(uint256) view returns (address)",
  "function tokenURI(uint256) view returns (string)",
  "function erc8004AgentIdByLooper(uint256) view returns (uint256)",
  "function tokenBoundAccount(uint256) view returns (address)",
]);

const registryAbi = parseAbi([
  "function tokenURI(uint256) view returns (string)",
  "function ownerOf(uint256) view returns (address)",
  "function getAgentWallet(uint256) view returns (address)",
]);

const adapterAbi = parseAbi([
  "function bindingOf(uint256) view returns ((uint8,address,uint256))",
  "function isController(uint256,address) view returns (bool)",
]);

function makeClient(url) {
  return createPublicClient({ chain: base, transport: http(url, { timeout: 20_000, retryCount: 1 }) });
}

let clients = config.rpcUrls.map(makeClient);
let active = 0;

/** Try each configured RPC in order. Public Base RPCs rate-limit; rotate on failure. */
export async function withClient(fn) {
  let lastErr;
  for (let i = 0; i < clients.length; i++) {
    const idx = (active + i) % clients.length;
    try {
      const out = await fn(clients[idx]);
      active = idx;
      return out;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("no RPC available");
}

/**
 * Read owners + agent ids + TBAs for a page of Looper token ids.
 * Every requested id must resolve: viem multicall surfaces per-call failures,
 * which we report instead of silently dropping (undercounting a holder set).
 */
export async function readLooperPage(ids) {
  return withClient(async (client) => {
    const contracts = [];
    for (const id of ids) {
      contracts.push(
        { address: config.loopers, abi: loopersAbi, functionName: "ownerOf", args: [BigInt(id)] },
        {
          address: config.loopers,
          abi: loopersAbi,
          functionName: "erc8004AgentIdByLooper",
          args: [BigInt(id)],
        },
        { address: config.loopers, abi: loopersAbi, functionName: "tokenBoundAccount", args: [BigInt(id)] },
      );
    }
    const results = await client.multicall({ contracts, allowFailure: true });
    const out = [];
    for (let i = 0; i < ids.length; i++) {
      const owner = results[i * 3];
      const agent = results[i * 3 + 1];
      const tba = results[i * 3 + 2];
      out.push({
        looperId: ids[i],
        owner: owner?.status === "success" ? owner.result : null,
        // an unactivated Looper reports agent id 0 — that means "no agent", not agent #0
        agentId:
          agent?.status === "success" && Number(agent.result) > 0 ? Number(agent.result) : null,
        tba:
          tba?.status === "success" && /^0x[0-9a-fA-F]{40}$/.test(String(tba.result)) &&
          !/^0x0{40}$/i.test(String(tba.result))
            ? tba.result
            : null,
        ownerError: owner?.status === "failure" ? String(owner.error).slice(0, 160) : null,
      });
    }
    return out;
  });
}

export async function verifyWalletSignature(address, message, signature) {
  return withClient(client => client.verifyMessage({address, message, signature}));
}

export async function readAgentWallet(agentId) {
  return withClient((client) =>
    client.readContract({
      address: config.registry,
      abi: registryAbi,
      functionName: "getAgentWallet",
      args: [BigInt(agentId)],
    }),
  );
}

export async function readAgentUri(agentId) {
  return withClient((client) =>
    client.readContract({
      address: config.registry,
      abi: registryAbi,
      functionName: "tokenURI",
      args: [BigInt(agentId)],
    }),
  );
}

export async function readLooperBalance(address) {
  return withClient(client => client.readContract({address: config.loopers, abi: loopersAbi, functionName: "balanceOf", args: [address]}));
}

export async function readTotalSupply() {
  return withClient((client) =>
    client.readContract({ address: config.loopers, abi: loopersAbi, functionName: "totalSupply" }),
  );
}
