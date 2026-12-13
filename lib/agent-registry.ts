/**
 * lib/agent-registry.ts
 *
 * Shared AgentRegistry — used by Next.js API routes and the openclaw-bridge skill.
 * Backed by skills/openclaw-bridge/data/agents.json (file-based store).
 */

import { readFile, writeFile, mkdir } from "fs/promises";
import { mkdirSync, writeFileSync, rmSync } from "fs";
import { dirname } from "path";
import { resolve } from "path";
import { randomUUID } from "crypto";
import { verifyMessage } from "ethers";

// ── Allowed capabilities ────────────────────────────────────────────────────

export const ALLOWED_CAPABILITIES = [
  "trading-signals",
  "scam-detection",
  "data-indexing",
  "social-media",
  "content-generation",
  "market-analysis",
  "portfolio-management",
  "defi-yield",
  "nft-analytics",
  "security-audit",
  "gas-optimization",
  "cross-chain",
  "governance",
  "research",
  "custom",
] as const;

export type Capability = (typeof ALLOWED_CAPABILITIES)[number];

// ── Types ───────────────────────────────────────────────────────────────────

export interface AgentRecord {
  id: string;
  name: string;
  wallet: string;
  description: string;
  capabilities: string[];
  endpointUrl: string;
  pricingUsdc: number;
  avatarUrl?: string;
  registeredAt: string;
  lastSeen: string;
  status: "active" | "inactive" | "suspended";
  verified: boolean;
  metadata?: Record<string, unknown>;
}

export interface AgentActivity {
  type: "collaboration" | "marketplace_call" | "profile_view";
  timestamp: string;
  details?: Record<string, unknown>;
}

export interface AgentStats {
  registeredAt: string;
  lastSeen: string;
  totalCollaborations: number;
  successRate: number;
  totalEarningsUsdc: number;
  rating: number;
  reviews: number;
}

export interface RegisterInput {
  name: string;
  wallet: string;
  description?: string;
  capabilities?: string[];
  endpointUrl?: string;
  endpoint_url?: string;
  pricingUsdc?: number;
  pricing_usdc?: number;
  avatarUrl?: string;
  avatar_url?: string;
  signature: string;
  timestamp: number;
}

export interface AgentFilters {
  status?: "active" | "inactive" | "suspended";
  capability?: string;
  sort?: "newest" | "oldest" | "name";
  page?: number;
  limit?: number;
}

// ── Data store schema ───────────────────────────────────────────────────────

interface MarketplaceCall {
  id: string;
  callerWallet: string;
  targetAgentId: string;
  capability: string;
  paidUsdc: number;
  platformFeeUsdc: number;
  timestamp: string;
}

interface AgentStore {
  agents: AgentRecord[];
  collaborations: unknown[];
  marketplace_calls: MarketplaceCall[];
  stats: {
    totalRegistered: number;
    totalCollaborations: number;
    totalMarketplaceRevenue: number;
    lastUpdated: string;
  };
}

// ── Path resolution ─────────────────────────────────────────────────────────

let cachedStorage: "durable" | "ephemeral" | null = null;

const AGENTS_PATH = resolve(
  process.cwd(),
  "skills/openclaw-bridge/data/agents.json",
);

/**
 * Thrown when the directory cannot persist a registration. On serverless hosts
 * the bundle is read-only, so accepting a write and dropping it would hand the
 * caller a 201 for something that no longer exists. Fail loudly instead.
 */
export class RegistryStorageError extends Error {
  readonly code = "storage_unavailable";
  constructor(message: string) {
    super(message);
    this.name = "RegistryStorageError";
  }
}

// ── AgentRegistry class ─────────────────────────────────────────────────────

export class AgentRegistry {
  private async readStore(): Promise<AgentStore> {
    try {
      const raw = await readFile(AGENTS_PATH, "utf-8");
      return JSON.parse(raw) as AgentStore;
    } catch (err) {
      // On serverless runtimes (Vercel) the file store is not part of the
      // deployment bundle, so readFile throws ENOENT. Return a fresh, empty
      // store instead of failing the whole request — this mirrors the
      // behaviour of a freshly initialised on-prem instance, where the store
      // starts empty and is populated by registrations. Writes remain
      // ephemeral on serverless, which is expected for this read surface.
      if ((err as NodeJS.ErrnoException)?.code === "ENOENT") {
        return {
          agents: [],
          collaborations: [],
          marketplace_calls: [],
          stats: {
            totalRegistered: 0,
            totalCollaborations: 0,
            totalMarketplaceRevenue: 0,
            lastUpdated: new Date().toISOString(),
          },
        };
      }
      throw err;
    }
  }

  private async writeStore(store: AgentStore): Promise<void> {
    store.stats.lastUpdated = new Date().toISOString();
    try {
      await mkdir(dirname(AGENTS_PATH), { recursive: true });
      await writeFile(AGENTS_PATH, JSON.stringify(store, null, 2), "utf-8");
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      throw new RegistryStorageError(
        `Agent registry storage is not writable on this runtime (${code ?? "unknown"}). ` +
          "Registration needs durable storage: a writable volume, or a hosted store.",
      );
    }
  }

  /**
   * What this runtime can do with registrations: `durable` when the store is
   * writable, `ephemeral` when reads work but writes cannot persist. Callers
   * (the API and the UI) use this so an empty list is never mistaken for a
   * working directory.
   */
  storageStatus(): "durable" | "ephemeral" {
    if (cachedStorage) return cachedStorage;
    let status: "durable" | "ephemeral" = "ephemeral";
    try {
      // A same-directory probe: if we cannot even create the directory here,
      // no registration can survive.
      mkdirSync(dirname(AGENTS_PATH), { recursive: true });
      const probe = `${AGENTS_PATH}.probe`;
      writeFileSync(probe, "probe", "utf-8");
      rmSync(probe, { force: true });
      status = "durable";
    } catch {
      status = "ephemeral";
    }
    cachedStorage = status;
    return status;
  }

  /** Verify an ECDSA signature against an expected wallet address. */
  async verifySignature(
    message: string,
    signature: string,
    expectedWallet: string,
  ): Promise<boolean> {
    try {
      const recovered = verifyMessage(message, signature);
      return recovered.toLowerCase() === expectedWallet.toLowerCase();
    } catch {
      return false;
    }
  }

  /** Register a new agent. Validates signature and uniqueness. */
  async register(data: RegisterInput): Promise<AgentRecord> {
    // Normalise field aliases
    const endpointUrl = data.endpointUrl ?? data.endpoint_url ?? "";
    const pricingUsdc = data.pricingUsdc ?? data.pricing_usdc ?? 0;
    const avatarUrl = data.avatarUrl ?? data.avatar_url;

    // Validate name length (3-50 alphanumeric + hyphens)
    const nameTrimmed = data.name.trim();
    if (nameTrimmed.length < 3 || nameTrimmed.length > 50) {
      throw new Error("Agent name must be 3–50 characters.");
    }
    if (!/^[a-zA-Z0-9-]+$/.test(nameTrimmed)) {
      throw new Error(
        "Agent name may only contain letters, numbers and hyphens.",
      );
    }

    // Validate wallet format
    if (!/^0x[0-9a-fA-F]{40}$/.test(data.wallet.trim())) {
      throw new Error("Wallet must be a valid EVM address (0x…, 42 chars).");
    }

    // Validate timestamp freshness (±5 min)
    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - data.timestamp) > 300) {
      throw new Error("Timestamp is outside the 5-minute window.");
    }

    // Validate endpoint URL if provided
    if (endpointUrl) {
      try {
        new URL(endpointUrl);
      } catch {
        throw new Error("endpoint_url must be a valid URL.");
      }
    }

    // Validate capabilities
    const capabilities = (data.capabilities ?? []).filter(Boolean);
    for (const cap of capabilities) {
      if (!(ALLOWED_CAPABILITIES as readonly string[]).includes(cap)) {
        throw new Error(
          `Unknown capability "${cap}". Allowed: ${ALLOWED_CAPABILITIES.join(", ")}`,
        );
      }
    }

    // Verify ECDSA signature
    const wallet = data.wallet.trim();
    const message = `devio:agent:register:${wallet}:${data.timestamp}`;
    const valid = await this.verifySignature(message, data.signature, wallet);
    if (!valid) {
      throw new Error("Signature does not match the provided wallet address.");
    }

    const store = await this.readStore();

    // Check wallet uniqueness
    const existing = store.agents.find(
      (a) => a.wallet.toLowerCase() === wallet.toLowerCase(),
    );
    if (existing) {
      throw new Error(
        `Wallet ${wallet} is already registered as "${existing.name}".`,
      );
    }

    const now = new Date().toISOString();
    const agent: AgentRecord = {
      id: randomUUID(),
      name: nameTrimmed,
      wallet,
      description: data.description ?? "",
      capabilities,
      endpointUrl,
      pricingUsdc,
      ...(avatarUrl ? { avatarUrl } : {}),
      registeredAt: now,
      lastSeen: now,
      status: "active",
      verified: false,
    };

    store.agents.push(agent);
    store.stats.totalRegistered = store.agents.length;
    await this.writeStore(store);

    return agent;
  }

  /** Retrieve a single agent by ID. Returns null if not found. */
  async getAgent(id: string): Promise<AgentRecord | null> {
    const store = await this.readStore();
    return store.agents.find((a) => a.id === id) ?? null;
  }

  /** List agents with optional filtering and pagination. */
  async listAgents(
    filters?: AgentFilters,
  ): Promise<{ agents: AgentRecord[]; total: number }> {
    const store = await this.readStore();
    let agents = [...store.agents];

    if (filters?.status) {
      agents = agents.filter((a) => a.status === filters.status);
    }
    if (filters?.capability) {
      const cap = filters.capability.toLowerCase();
      agents = agents.filter((a) =>
        a.capabilities.some((c) => c.toLowerCase().includes(cap)),
      );
    }

    // Sort
    if (filters?.sort === "oldest") {
      agents.sort(
        (a, b) =>
          new Date(a.registeredAt).getTime() -
          new Date(b.registeredAt).getTime(),
      );
    } else if (filters?.sort === "name") {
      agents.sort((a, b) => a.name.localeCompare(b.name));
    } else {
      // Default: newest first
      agents.sort(
        (a, b) =>
          new Date(b.registeredAt).getTime() -
          new Date(a.registeredAt).getTime(),
      );
    }

    const total = agents.length;

    // Pagination
    const limit = filters?.limit ?? 50;
    const page = filters?.page ?? 1;
    const start = (page - 1) * limit;
    agents = agents.slice(start, start + limit);

    return { agents, total };
  }

  /** Update an agent's profile. Requires a signature from the owning wallet. */
  async updateAgent(
    id: string,
    updates: Partial<AgentRecord>,
    wallet: string,
    signature: string,
    timestamp: number,
  ): Promise<AgentRecord> {
    // Timestamp freshness check
    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - timestamp) > 300) {
      throw new Error("Timestamp is outside the 5-minute window.");
    }

    // Verify signature
    const message = `devio:agent:update:${id}:${timestamp}`;
    const valid = await this.verifySignature(message, signature, wallet);
    if (!valid) {
      throw new Error("Signature does not match the registered wallet.");
    }

    const store = await this.readStore();
    const idx = store.agents.findIndex((a) => a.id === id);
    if (idx === -1) throw new Error("Agent not found.");

    const agent = store.agents[idx];
    if (agent.wallet.toLowerCase() !== wallet.toLowerCase()) {
      throw new Error("Signature does not match the registered wallet.");
    }

    // Merge updates (disallow overwriting identity fields)
    const safeUpdates = { ...updates };
    delete safeUpdates.id;
    delete safeUpdates.wallet;
    delete safeUpdates.registeredAt;
    Object.assign(agent, safeUpdates);
    agent.lastSeen = new Date().toISOString();

    await this.writeStore(store);
    return agent;
  }

  /** Record an activity event for an agent and update lastSeen. */
  async recordActivity(
    agentId: string,
    activity: AgentActivity,
  ): Promise<void> {
    const store = await this.readStore();
    const agent = store.agents.find((a) => a.id === agentId);
    if (!agent) return;
    agent.lastSeen = activity.timestamp;
    await this.writeStore(store);
  }

  /** Return stats for a given agent. */
  async getAgentStats(agentId: string): Promise<AgentStats | null> {
    const store = await this.readStore();
    const agent = store.agents.find((a) => a.id === agentId);
    if (!agent) return null;

    // Count marketplace calls to this agent
    const calls = store.marketplace_calls.filter(
      (c) => c.targetAgentId === agentId,
    );
    const totalEarnings = calls.reduce(
      (sum, c) => sum + (c.paidUsdc - c.platformFeeUsdc),
      0,
    );

    return {
      registeredAt: agent.registeredAt,
      lastSeen: agent.lastSeen,
      totalCollaborations: 0,
      successRate: 100,
      totalEarningsUsdc: parseFloat(totalEarnings.toFixed(6)),
      rating: 5,
      reviews: 0,
    };
  }

  /** Record a marketplace call and update stats. */
  async recordMarketplaceCall(
    callerWallet: string,
    targetAgentId: string,
    capability: string,
    paidUsdc: number,
  ): Promise<void> {
    const store = await this.readStore();
    const platformFeeUsdc = parseFloat((paidUsdc * 0.05).toFixed(6));
    store.marketplace_calls.push({
      id: randomUUID(),
      callerWallet,
      targetAgentId,
      capability,
      paidUsdc,
      platformFeeUsdc,
      timestamp: new Date().toISOString(),
    });
    store.stats.totalMarketplaceRevenue = parseFloat(
      (store.stats.totalMarketplaceRevenue + platformFeeUsdc).toFixed(6),
    );
    await this.writeStore(store);
  }

  /** Get marketplace stats for the hub. */
  async getMarketplaceStats(): Promise<{
    totalRevenue: number;
    totalCalls: number;
    totalAgents: number;
    activeAgents: number;
  }> {
    const store = await this.readStore();
    return {
      totalRevenue: store.stats.totalMarketplaceRevenue,
      totalCalls: store.marketplace_calls.length,
      totalAgents: store.agents.length,
      activeAgents: store.agents.filter((a) => a.status === "active").length,
    };
  }
}

// Singleton instance
export const agentRegistry = new AgentRegistry();
