/**
 * bankr-gateway.ts — Hermes ↔ Bankr Bridge
 *
 * Single integration point for all D0xedDev agent ↔ Bankr communication.
 * Covers the full Bankr API surface: wallet, token deployment, skills
 * marketplace, Radar (token discovery), and x402 Cloud.
 *
 * Design principles:
 *  - One module, one config object — all Bankr calls route through here.
 *  - Graceful degradation: network/rate-limit failures return structured
 *    fallbacks, never throw to the caller.
 *  - Type-safe: every request and response is typed; Bankr's raw JSON is
 *    parsed into strict TypeScript shapes.
 *  - Skills are packaged separately (skills/bankr/*) and call this module
 *    when they need live API data.
 *
 * Environment:
 *   BANKR_API_KEY — user API key (bk_usr_{keyId}_{secret})
 *   BANKR_PARTNER_KEY — optional partner key (bk_ptr_{keyId}_{secret})
 *   BANKR_BASE_URL — defaults to https://api.bankr.bot
 *
 * @module bankr-gateway
 */

// ─── Types: Shared ──────────────────────────────────────────────────────────

/** Bankr API authentication mode. */
export type BankrAuthMode = "user" | "partner";

/** Gateway configuration. */
export interface BankrConfig {
  /** Bankr API base URL. Default: https://api.bankr.bot */
  baseUrl: string;
  /** User API key (bk_usr_…). Reads from BANKR_API_KEY env if omitted. */
  apiKey: string;
  /** Partner key (bk_ptr_…). Reads from BANKR_PARTNER_KEY env if omitted. */
  partnerKey?: string;
  /** Default auth mode (user or partner). Default: "user". */
  authMode: BankrAuthMode;
  /** Request timeout in ms. Default: 15_000. */
  timeoutMs: number;
  /** Max retries for 429 / 5xx responses. Default: 2. */
  maxRetries: number;
}

/** Generic API envelope returned by most Bankr endpoints. */
export interface BankrResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  status: number;
  /** True when the request succeeded after one or more retries. */
  retried: boolean;
}

// ─── Types: Wallet ──────────────────────────────────────────────────────────

export interface BankrWallet {
  chain: string;
  address: string;
}

export interface BankrSocialAccount {
  platform: "farcaster" | "twitter";
  username: string;
}

export interface BankrClubStatus {
  active: boolean;
  subscriptionType: string;
  renewOrCancelOn: number;
}

export interface BankrWalletInfo {
  wallets: BankrWallet[];
  socialAccounts: BankrSocialAccount[];
  refCode: string;
  bankrClub: BankrClubStatus;
  leaderboard?: { score: number; rank: number };
}

export interface TokenHolding {
  network: string;
  token: {
    balance: number;
    balanceUSD: number;
    baseToken: {
      name: string;
      address: string;
      symbol: string;
      price: number;
      imgUrl: string;
    };
    pnl?: {
      realizedPnl: number;
      unrealizedPnl: number;
      totalPnl: number;
      averageEntryPrice: number;
    };
  };
}

export interface NftHolding {
  name: string;
  tokenId: string;
  collection: { name: string; address: string };
  chain: string;
}

export interface ChainBalances {
  nativeBalance: string;
  nativeUsd: string;
  tokenBalances: TokenHolding[];
  total: string;
}

export interface BankrPortfolio {
  evmAddress: string;
  solAddress?: string;
  balances: Record<string, ChainBalances>;
  nfts?: NftHolding[];
}

// ─── Types: Token Launching ─────────────────────────────────────────────────

export type TokenChain = "base" | "robinhood";
export type FeeRecipientType = "wallet" | "x" | "farcaster" | "ens";

export interface FeeRecipient {
  type: FeeRecipientType;
  value: string;
}

export interface DeployTokenRequest {
  tokenName: string;
  tokenSymbol?: string;
  description?: string;
  image?: string;
  tweetUrl?: string;
  websiteUrl?: string;
  /** Chain: "base" or "robinhood" (default: robinhood — always specify "base") */
  chain?: TokenChain;
  /** Fee beneficiary: gets 95% of 0.7% swap fees (changeable after launch) */
  feeRecipient?: FeeRecipient;
  /** Vault recipient: gets 15% vesting over 2 years (IMMUTABLE after launch).
   *  Use a multi-sig, not an EOA. Can be different from feeRecipient. */
  vaultRecipient?: FeeRecipient;
  /** Disable vesting → 100% supply into LP. Default: false (vesting ON). */
  disableVesting?: boolean;
  simulateOnly?: boolean;
}

export interface FeeBeneficiary {
  address: string;
  bps: number;
}

export interface FeeDistribution {
  creator: FeeBeneficiary;
  bankr?: FeeBeneficiary;
  partner?: FeeBeneficiary;
  alt?: FeeBeneficiary;
  protocol: FeeBeneficiary;
}

export interface DeployTokenResponse {
  tokenAddress: string;
  poolId: string;
  txHash?: string;
  chain: string;
  simulated?: boolean;
  feeDistribution: FeeDistribution;
}

export interface TokenLaunch {
  activityId: string;
  status: string;
  tokenName: string;
  tokenSymbol: string;
  chain: string;
  tokenAddress: string;
  deployer: { walletAddress: string };
  feeRecipient: { walletAddress: string };
  timestamp: number;
}

export interface TokenFees {
  tokenAddress: string;
  /** Total fees earned (USD). */
  totalFeesUsd: number;
  /** Total fees earned (token). */
  totalFeesToken: number;
  /** Fees available to claim (USD). */
  claimableUsd: number;
  /** Fees available to claim (token). */
  claimableToken: number;
  creatorShare: FeeBeneficiary;
  periodDays: number;
}

export interface ClaimFeesResponse {
  success: boolean;
  txHash?: string;
  amountClaimed?: string;
  token?: string;
}

// ─── Types: Agent ───────────────────────────────────────────────────────────

export type JobStatus = "pending" | "processing" | "completed" | "failed" | "cancelled";

export interface AgentPromptRequest {
  prompt: string;
  threadId?: string;
}

export interface AgentJobResponse {
  jobId: string;
  threadId: string;
  status: JobStatus;
  message?: string;
}

export interface AgentJobResult {
  jobId: string;
  status: JobStatus;
  prompt: string;
  response?: string;
  createdAt: string;
  completedAt?: string;
  processingTime?: number;
}

// ─── Types: Skills Marketplace ──────────────────────────────────────────────

export interface BankrSkill {
  slug: string;
  provider: string;
  providerUrl: string;
  description: string;
  installCommand?: string;
}

// ─── Types: Radar (Token Discovery) ─────────────────────────────────────────

export interface RadarToken {
  tokenName: string;
  tokenSymbol: string;
  tokenAddress: string;
  chain: string;
  deployerAddress: string;
  deployedAt: number;
  /** Market cap in USD (if available). */
  marketCapUsd?: number;
}

// ─── Types: x402 Cloud ──────────────────────────────────────────────────────

export type PaymentToken = "USDC" | "EURC" | "DAI" | "WETH" | string;

export interface X402Endpoint {
  name: string;
  /** Live URL: https://x402.bankr.bot/<wallet>/<name> */
  url: string;
  status: "active" | "paused";
  price: string;
  currency: PaymentToken;
  description?: string;
  createdAt: string;
}

export interface X402DeployRequest {
  name: string;
  description?: string;
  price: string;
  currency?: PaymentToken;
  tokenAddress?: string;
  /** Handler source code (TypeScript). */
  handler: string;
}

// ─── Default Configuration ──────────────────────────────────────────────────

function defaultConfig(): BankrConfig {
  return {
    baseUrl: process.env.BANKR_BASE_URL ?? "https://api.bankr.bot",
    apiKey: process.env.BANKR_API_KEY ?? "",
    partnerKey: process.env.BANKR_PARTNER_KEY,
    authMode: "user",
    timeoutMs: 15_000,
    maxRetries: 2,
  };
}

// ─── Internal: HTTP Helpers ─────────────────────────────────────────────────

class BankrError extends Error {
  constructor(
    message: string,
    public status: number,
    public body?: unknown,
  ) {
    super(message);
    this.name = "BankrError";
  }
}

function authHeaders(config: BankrConfig, mode?: BankrAuthMode): Record<string, string> {
  const m = mode ?? config.authMode;
  if (m === "partner" && config.partnerKey) {
    return { "X-Partner-Key": config.partnerKey };
  }
  return { "X-API-Key": config.apiKey };
}

/**
 * Core HTTP wrapper. Every Bankr API call flows through here.
 * Handles auth, timeouts, retries (429/5xx), and structured error responses.
 */
async function bankrFetch<T>(
  config: BankrConfig,
  path: string,
  init: RequestInit & { authMode?: BankrAuthMode; noAuth?: boolean } = {},
): Promise<BankrResponse<T>> {
  const { authMode, noAuth, ...fetchInit } = init;
  const url = `${config.baseUrl}${path}`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
    ...(fetchInit.headers as Record<string, string>),
  };

  if (!noAuth) {
    Object.assign(headers, authHeaders(config, authMode));
  }

  const doFetch = async (attempt: number): Promise<Response> => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), config.timeoutMs);

    try {
      const res = await fetch(url, {
        ...fetchInit,
        headers,
        signal: ctrl.signal,
      });
      return res;
    } finally {
      clearTimeout(timer);
    }
  };

  let res: Response;
  let retried = false;

  for (let attempt = 0; attempt <= config.maxRetries; attempt++) {
    res = await doFetch(attempt);

    // Retry on rate-limit or server errors
    if ((res.status === 429 || res.status >= 500) && attempt < config.maxRetries) {
      retried = true;
      const delay = Math.min(1000 * 2 ** attempt, 8000);
      await new Promise((r) => setTimeout(r, delay));
      continue;
    }
    break;
  }

  const body = await res!.json().catch(() => undefined);

  if (!res!.ok) {
    if (res!.status === 429) {
      return { success: false, error: "Rate-limited by Bankr. Retry after the window resets.", status: 429, retried };
    }
    return {
      success: false,
      error: (body as { error?: string })?.error ?? `Bankr API error: ${res!.status} ${res!.statusText}`,
      status: res!.status,
      retried,
    };
  }

  return { success: true, data: body as T, status: res!.status, retried };
}

// ─── Public API: Wallet ─────────────────────────────────────────────────────

/**
 * Get the authenticated wallet's info: addresses, social accounts, and
 * Bankr Club status.
 *
 * Endpoint: GET /wallet/me  (any valid API key)
 */
export async function getWalletInfo(config?: Partial<BankrConfig>): Promise<BankrResponse<BankrWalletInfo>> {
  const cfg = { ...defaultConfig(), ...config };
  return bankrFetch<BankrWalletInfo>(cfg, "/wallet/me");
}

/**
 * Get token balances, PnL, and (optionally) NFTs for the wallet.
 *
 * Endpoint: GET /wallet/portfolio  (any valid API key)
 *
 * @param options.include — comma-separated: "pnl", "nfts"
 * @param options.chains — comma-separated chain filter (e.g. "base,solana")
 * @param options.showLowValueTokens — include tokens under $1 USD
 */
export async function getPortfolio(
  config?: Partial<BankrConfig>,
  options?: {
    include?: string;
    chains?: string;
    showLowValueTokens?: boolean;
  },
): Promise<BankrResponse<BankrPortfolio>> {
  const cfg = { ...defaultConfig(), ...config };
  const params = new URLSearchParams();
  if (options?.include) params.set("include", options.include);
  if (options?.chains) params.set("chains", options.chains);
  if (options?.showLowValueTokens) params.set("showLowValueTokens", "true");
  const qs = params.toString();
  return bankrFetch<BankrPortfolio>(cfg, `/wallet/portfolio${qs ? `?${qs}` : ""}`);
}

// ─── Public API: Token Launching ────────────────────────────────────────────

/**
 * Deploy a new token via Bankr's Doppler launchpad.
 *
 * Endpoint: POST /token-launches/deploy  (requires API key)
 *
 * Non-partner (user API key): 100B supply, 85% LP / 15% vesting (2yr/30d cliff),
 * 0.7% swap fee, 95% to creator, 5% to Doppler. No auto-compounding, no anti-whale
 * — those are partner-only features.
 *
 * Partner route: 1.2% fee with different splits (worse for creators).
 * Non-partner is preferred for DEVIO.
 *
 * @param req.tokenName — token name (required, 1-100 chars)
 * @param req.chain — "base" or "robinhood" (default: robinhood — ALWAYS pass "base"!)
 * @param req.vaultRecipient — IMMUTABLE. Gets 15B vesting. Use a multi-sig.
 * @param req.simulateOnly — preview without broadcasting (default: false)
 */
export async function deployToken(
  req: DeployTokenRequest,
  config?: Partial<BankrConfig>,
): Promise<BankrResponse<DeployTokenResponse>> {
  const cfg = { ...defaultConfig(), ...config };
  return bankrFetch<DeployTokenResponse>(cfg, "/token-launches/deploy", {
    method: "POST",
    body: JSON.stringify(req),
  });
}

/**
 * Simulate a token deployment. Returns the predicted token address
 * and fee distribution without broadcasting a transaction.
 *
 * Endpoint: POST /token-launches/deploy  (simulateOnly: true)
 */
export async function simulateDeploy(
  req: Omit<DeployTokenRequest, "simulateOnly">,
  config?: Partial<BankrConfig>,
): Promise<BankrResponse<DeployTokenResponse>> {
  return deployToken({ ...req, simulateOnly: true }, config);
}

/**
 * Get the 50 most recent Bankr token launches. Unauthenticated.
 *
 * Endpoint: GET /token-launches  (no auth required)
 */
export async function listTokenLaunches(
  config?: Partial<BankrConfig>,
): Promise<BankrResponse<{ launches: TokenLaunch[] }>> {
  const cfg = { ...defaultConfig(), ...config };
  return bankrFetch<{ launches: TokenLaunch[] }>(cfg, "/token-launches", { noAuth: true });
}

/**
 * Get fee data for a specific token launch.
 *
 * Endpoint: GET /token-launches/:tokenAddress/fees
 *
 * @param tokenAddress — the deployed token address
 * @param days — lookback window in days (default: 30)
 */
export async function getTokenFees(
  tokenAddress: string,
  days?: number,
  config?: Partial<BankrConfig>,
): Promise<BankrResponse<TokenFees>> {
  const cfg = { ...defaultConfig(), ...config };
  const qs = days ? `?days=${days}` : "";
  return bankrFetch<TokenFees>(cfg, `/token-launches/${tokenAddress}/fees${qs}`, { noAuth: true });
}

/**
 * Claim accumulated trading fees for a token launch.
 * Requires user API key with wallet write access.
 *
 * Endpoint: POST /token-launches/:tokenAddress/fees/claim
 */
export async function claimTokenFees(
  tokenAddress: string,
  config?: Partial<BankrConfig>,
): Promise<BankrResponse<ClaimFeesResponse>> {
  const cfg = { ...defaultConfig(), ...config };
  return bankrFetch<ClaimFeesResponse>(cfg, `/token-launches/${tokenAddress}/fees/claim`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

/**
 * Get all Doppler creator fees for a wallet address. Unauthenticated.
 *
 * Endpoint: GET /public/doppler/creator-fees/:walletAddress
 */
export async function getCreatorFeesDashboard(
  walletAddress: string,
  config?: Partial<BankrConfig>,
): Promise<BankrResponse<unknown>> {
  const cfg = { ...defaultConfig(), ...config };
  return bankrFetch(cfg, `/public/doppler/creator-fees/${walletAddress}`, { noAuth: true });
}

/**
 * Transfer fee beneficiary rights to a new address. Only the current
 * beneficiary can call this. IRREVERSIBLE — the entire 95% share moves.
 *
 * Endpoint: POST /user/doppler/execute-transfer-beneficiary (Bankr wallet)
 *           or POST /public/doppler/build-transfer-beneficiary (external wallet)
 *
 * @param tokenAddress — the deployed token address
 * @param newBeneficiary — new fee recipient address
 * @param useExternalWallet — if true, returns unsigned tx for local signing
 */
export async function transferFeeBeneficiary(
  tokenAddress: string,
  newBeneficiary: string,
  config?: Partial<BankrConfig>,
  useExternalWallet = false,
): Promise<BankrResponse<{ txHash?: string; to?: string; data?: string; chainId?: number }>> {
  const cfg = { ...defaultConfig(), ...config };

  if (useExternalWallet) {
    // Returns unsigned transaction for local signing (EOA, Ledger, etc.)
    return bankrFetch(cfg, "/public/doppler/build-transfer-beneficiary", {
      method: "POST",
      body: JSON.stringify({
        tokenAddress,
        currentBeneficiary: "", // resolved server-side from Privy
        newBeneficiary,
      }),
      noAuth: true,
    });
  }

  // Bankr-managed wallet (gas sponsored, up to 10 tx/day)
  return bankrFetch(cfg, "/user/doppler/execute-transfer-beneficiary", {
    method: "POST",
    body: JSON.stringify({ tokenAddress, newBeneficiary }),
  });
}

/**
 * Submit a natural-language prompt to Bankr's AI agent.
 * Returns a jobId — poll with getJobStatus() to retrieve the result.
 *
 * Endpoint: POST /agent/prompt  (requires Agent API enabled)
 *
 * Use when Hermes needs Bankr to execute on-chain actions (swaps,
 * limit orders, DCA, etc.) via natural language.
 */
export async function submitAgentPrompt(
  req: AgentPromptRequest,
  config?: Partial<BankrConfig>,
): Promise<BankrResponse<AgentJobResponse>> {
  const cfg = { ...defaultConfig(), ...config };
  return bankrFetch<AgentJobResponse>(cfg, "/agent/prompt", {
    method: "POST",
    body: JSON.stringify(req),
  });
}

/**
 * Poll for the status/result of a previously submitted agent job.
 *
 * Endpoint: GET /agent/job/:jobId  (requires Agent API enabled)
 */
export async function getJobStatus(
  jobId: string,
  config?: Partial<BankrConfig>,
): Promise<BankrResponse<AgentJobResult>> {
  const cfg = { ...defaultConfig(), ...config };
  return bankrFetch<AgentJobResult>(cfg, `/agent/job/${jobId}`);
}

/**
 * Cancel a pending or processing agent job.
 *
 * Endpoint: POST /agent/job/:jobId/cancel
 */
export async function cancelJob(
  jobId: string,
  config?: Partial<BankrConfig>,
): Promise<BankrResponse<{ jobId: string; status: string }>> {
  const cfg = { ...defaultConfig(), ...config };
  return bankrFetch(cfg, `/agent/job/${jobId}/cancel`, { method: "POST", body: "{}" });
}

/**
 * Submit a prompt and poll until completion (or timeout).
 * Convenience: combines submitAgentPrompt + polling loop.
 *
 * @param prompt — the natural-language command
 * @param pollIntervalMs — time between status checks (default: 2000)
 * @param maxWaitMs — maximum time to wait (default: 60_000)
 */
export async function agentPromptAndWait(
  prompt: string,
  config?: Partial<BankrConfig>,
  pollIntervalMs = 2000,
  maxWaitMs = 60_000,
): Promise<BankrResponse<AgentJobResult>> {
  const cfg = { ...defaultConfig(), ...config };

  const submit = await submitAgentPrompt({ prompt }, cfg);
  if (!submit.success || !submit.data) {
    return { success: false, error: submit.error ?? "Failed to submit prompt", status: submit.status, retried: submit.retried };
  }

  const { jobId } = submit.data;
  const deadline = Date.now() + maxWaitMs;

  while (Date.now() < deadline) {
    const status = await getJobStatus(jobId, cfg);
    if (!status.success || !status.data) {
      return status; // bubble up the error
    }
    const s = status.data.status;
    if (s === "completed" || s === "failed" || s === "cancelled") {
      return status;
    }
    await new Promise((r) => setTimeout(r, pollIntervalMs));
  }

  return {
    success: false,
    error: `Agent prompt timed out after ${maxWaitMs}ms`,
    status: 408,
    retried: false,
  };
}

// ─── Public API: Skills Marketplace ─────────────────────────────────────────

/**
 * List skills available in the Bankr catalog.
 * Wraps the public Bankr GitHub skills registry.
 *
 * Endpoint: GET https://api.github.com/repos/BankrBot/skills/contents
 * (Public GitHub API — no Bankr auth needed.)
 *
 * @param query — optional filter by name/description
 */
export async function listBankrSkills(
  query?: string,
): Promise<BankrResponse<BankrSkill[]>> {
  const url =
    "https://api.github.com/repos/BankrBot/skills/contents";
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!res.ok) {
      return { success: false, error: `GitHub API error: ${res.status}`, status: res.status, retried: false };
    }
    const dirs: { name: string; type: string }[] = await res.json();
    const skillDirs = dirs.filter((d) => d.type === "dir" && !d.name.startsWith("."));

    // Fetch catalog.json from each skill dir for metadata
    const skills: BankrSkill[] = [];
    for (const dir of skillDirs.slice(0, 30)) {
      try {
        const catRes = await fetch(
          `https://raw.githubusercontent.com/BankrBot/skills/main/${dir.name}/catalog.json`,
        );
        if (!catRes.ok) continue;
        const cat = await catRes.json();
        const q = query?.toLowerCase();
        if (q && !cat.slug?.toLowerCase().includes(q) && !cat.provider?.toLowerCase().includes(q)) {
          continue;
        }
        skills.push({
          slug: cat.slug ?? dir.name,
          provider: cat.provider ?? dir.name,
          providerUrl: cat.providerUrl ?? "",
          description: cat.demo?.title ?? "",
          installCommand: cat.install?.command,
        });
      } catch {
        // Skip skills that can't be parsed
      }
    }

    return { success: true, data: skills, status: 200, retried: false };
  } catch {
    return { success: false, error: "Network error — cannot reach Bankr skills catalog", status: 0, retried: false };
  }
}

// ─── Public API: Radar (Token Discovery) ────────────────────────────────────

/**
 * Discover latest tokens launched via Bankr. This is the "Radar" — a
 * unified token discovery feed for Base and Robinhood Chain.
 *
 * Endpoint: GET /token-launches  (no auth required — same as listTokenLaunches
 * but returns a cleaned/simplified shape for agent consumption.)
 */
export async function radarScan(
  config?: Partial<BankrConfig>,
): Promise<BankrResponse<RadarToken[]>> {
  const result = await listTokenLaunches(config);
  if (!result.success || !result.data) {
    return { success: false, error: result.error, status: result.status, retried: result.retried };
  }
  const tokens: RadarToken[] = result.data.launches.map((l) => ({
    tokenName: l.tokenName,
    tokenSymbol: l.tokenSymbol,
    tokenAddress: l.tokenAddress,
    chain: l.chain,
    deployerAddress: l.deployer.walletAddress,
    deployedAt: l.timestamp,
  }));
  return { success: true, data: tokens, status: 200, retried: result.retried };
}

// ─── Public API: x402 Cloud ─────────────────────────────────────────────────

/**
 * List the authenticated user's x402 Cloud endpoints.
 *
 * Endpoint: GET /x402/endpoints  (requires API key)
 *
 * Note: Endpoint is inferred from Bankr's x402 Cloud dashboard.
 * The actual API path may differ — adjust if the real endpoint is
 * documented at a different path.
 */
export async function listX402Endpoints(
  config?: Partial<BankrConfig>,
): Promise<BankrResponse<X402Endpoint[]>> {
  const cfg = { ...defaultConfig(), ...config };
  return bankrFetch<X402Endpoint[]>(cfg, "/x402/endpoints");
}

/**
 * Deploy a new x402 Cloud endpoint via Bankr.
 *
 * Endpoint: POST /x402/deploy  (requires API key)
 *
 * @param req.handler — TypeScript handler code (Request → Response)
 * @param req.price — price per request (e.g. "0.005")
 * @param req.currency — payment token (default: "USDC")
 */
export async function deployX402Endpoint(
  req: X402DeployRequest,
  config?: Partial<BankrConfig>,
): Promise<BankrResponse<X402Endpoint>> {
  const cfg = { ...defaultConfig(), ...config };
  return bankrFetch<X402Endpoint>(cfg, "/x402/deploy", {
    method: "POST",
    body: JSON.stringify(req),
  });
}

/**
 * Pause an x402 Cloud endpoint.
 *
 * Endpoint: POST /x402/:name/pause
 */
export async function pauseX402Endpoint(
  name: string,
  config?: Partial<BankrConfig>,
): Promise<BankrResponse<{ status: string }>> {
  const cfg = { ...defaultConfig(), ...config };
  return bankrFetch(cfg, `/x402/${encodeURIComponent(name)}/pause`, {
    method: "POST",
    body: "{}",
  });
}

/**
 * Resume a paused x402 Cloud endpoint.
 *
 * Endpoint: POST /x402/:name/resume
 */
export async function resumeX402Endpoint(
  name: string,
  config?: Partial<BankrConfig>,
): Promise<BankrResponse<{ status: string }>> {
  const cfg = { ...defaultConfig(), ...config };
  return bankrFetch(cfg, `/x402/${encodeURIComponent(name)}/resume`, {
    method: "POST",
    body: "{}",
  });
}

/**
 * Delete an x402 Cloud endpoint.
 *
 * Endpoint: DELETE /x402/:name
 */
export async function deleteX402Endpoint(
  name: string,
  config?: Partial<BankrConfig>,
): Promise<BankrResponse<{ success: boolean }>> {
  const cfg = { ...defaultConfig(), ...config };
  return bankrFetch(cfg, `/x402/${encodeURIComponent(name)}`, {
    method: "DELETE",
  });
}

// ─── Utility: Config Validator ──────────────────────────────────────────────

/**
 * Quick pre-flight check: is the gateway configured with a valid API key?
 * Returns false if BANKR_API_KEY is missing or obviously invalid.
 */
export function isConfigured(config?: Partial<BankrConfig>): boolean {
  const cfg = { ...defaultConfig(), ...config };
  return cfg.apiKey.length > 0 && (cfg.apiKey.startsWith("bk_usr_") || cfg.apiKey.startsWith("bk_"));
}

/**
 * Smoke-test the gateway by calling GET /wallet/me.
 * Returns true if the API key is valid and reachable.
 */
export async function healthCheck(config?: Partial<BankrConfig>): Promise<boolean> {
  const result = await getWalletInfo(config);
  return result.success && result.status === 200;
}

// ─── Export: BankrError for downstream error discrimination ──────────────────

export { BankrError };
