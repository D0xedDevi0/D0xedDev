export const LIVE_TRADING_APPROVAL_PHRASE = "CODY+SCOTT APPROVE LIVE TRADING";

export interface ReadinessCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface TradingLiveReadinessReport {
  generatedAt: string;
  mode: "dry-run" | "live";
  overallReady: boolean;
  canSubmitLiveTransactions: boolean;
  approval: {
    exactPhraseRequired: string;
    liveApproved: boolean;
  };
  secrets: {
    signerConfigured: boolean;
    signerValueRedacted: "configured:redacted" | "missing";
    forbiddenEchoes: string[];
  };
  killSwitch: {
    envValue: "true" | "false" | "unset" | "other";
    blocksLive: boolean;
    operatorMustFlipAfterFinalApproval: boolean;
  };
  walletIsolation: {
    tradingWallet: string;
    x402PaymentWallet: string;
    adminWallet: string;
    isolated: boolean;
  };
  riskLimits: {
    ethPerTrade: number;
    maxDailyLossEth: number;
    maxOpenPositions: number;
    minSafetyScore: number;
    withinBounds: boolean;
  };
  chain: {
    baseRpcConfigured: boolean;
    x402Network: string;
    x402PaymentConfigured: boolean;
  };
  requiredChecks: ReadinessCheck[];
  blockers: string[];
}

const SIGNER_ENV_KEY = ["TRADING", "WALLET", "PRIVATE", "KEY"].join("_");
const DEFAULT_MAX_ETH_PER_TRADE = 0.01;
const DEFAULT_MAX_DAILY_LOSS_ETH = 0.05;
const DEFAULT_MAX_OPEN_POSITIONS = 3;
const DEFAULT_MIN_SAFETY_SCORE = 80;

function envValue(key: string): string {
  return process.env[key]?.trim() ?? "";
}

function parseNumberEnv(key: string, fallback: number): number {
  const raw = envValue(key);
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : Number.NaN;
}

function normalizeAddress(address: string): string {
  return address.trim().toLowerCase();
}

function maskAddress(address: string): string {
  const clean = address.trim();
  if (!/^0x[a-fA-F0-9]{40}$/.test(clean)) return clean ? "invalid" : "missing";
  return `${clean.slice(0, 6)}…${clean.slice(-4)}`;
}

function classifyKillSwitch(): TradingLiveReadinessReport["killSwitch"] {
  const raw = envValue("TRADING_KILL_SWITCH");
  const envState = raw === "true" || raw === "false" ? raw : raw ? "other" : "unset";
  return {
    envValue: envState,
    blocksLive: raw !== "false",
    operatorMustFlipAfterFinalApproval: raw !== "false",
  };
}

function buildCheck(id: string, label: string, passed: boolean, detail: string): ReadinessCheck {
  return { id, label, passed, detail };
}

export function buildTradingLiveReadinessReport(): TradingLiveReadinessReport {
  const mode = envValue("TRADING_DRY_RUN") === "false" ? "live" : "dry-run";
  const approvalLive = envValue("TRADING_LIVE_APPROVAL") === LIVE_TRADING_APPROVAL_PHRASE;
  const signerConfigured = envValue(SIGNER_ENV_KEY).length > 0;
  const killSwitch = classifyKillSwitch();

  const tradingWalletRaw = envValue("TRADING_WALLET_ADDRESS");
  const x402WalletRaw = envValue("X402_PAYMENT_ADDRESS") || envValue("NEXT_PUBLIC_X402_PAYMENT_ADDRESS");
  const adminWalletRaw = envValue("ADMIN_WALLET");

  const tradingWallet = normalizeAddress(tradingWalletRaw);
  const x402Wallet = normalizeAddress(x402WalletRaw);
  const adminWallet = normalizeAddress(adminWalletRaw);
  const walletsPresent = Boolean(tradingWallet && x402Wallet && adminWallet);
  const walletsUnique = walletsPresent
    && tradingWallet !== x402Wallet
    && tradingWallet !== adminWallet
    && x402Wallet !== adminWallet;

  const ethPerTrade = parseNumberEnv("ETH_PER_TRADE", DEFAULT_MAX_ETH_PER_TRADE);
  const maxDailyLossEth = parseNumberEnv("MAX_DAILY_LOSS_ETH", DEFAULT_MAX_DAILY_LOSS_ETH);
  const maxOpenPositions = parseNumberEnv("MAX_OPEN_POSITIONS", DEFAULT_MAX_OPEN_POSITIONS);
  const minSafetyScore = parseNumberEnv("MIN_TRADE_SAFETY_SCORE", DEFAULT_MIN_SAFETY_SCORE);

  const riskLimitsWithinBounds = Number.isFinite(ethPerTrade)
    && Number.isFinite(maxDailyLossEth)
    && Number.isFinite(maxOpenPositions)
    && Number.isFinite(minSafetyScore)
    && ethPerTrade > 0
    && ethPerTrade <= DEFAULT_MAX_ETH_PER_TRADE
    && maxDailyLossEth > 0
    && maxDailyLossEth <= DEFAULT_MAX_DAILY_LOSS_ETH
    && maxOpenPositions >= 1
    && maxOpenPositions <= DEFAULT_MAX_OPEN_POSITIONS
    && minSafetyScore >= DEFAULT_MIN_SAFETY_SCORE
    && minSafetyScore <= 100;

  const baseRpcConfigured = Boolean(envValue("BASE_RPC_URL") || envValue("ALCHEMY_API_KEY"));
  const x402Network = envValue("X402_NETWORK") || "missing";
  const x402PaymentConfigured = Boolean(x402WalletRaw);

  const checks = [
    buildCheck("mode-live", "Live mode explicitly requested", mode === "live", "TRADING_DRY_RUN must be set to false for live readiness."),
    buildCheck("approval", "Exact live-fire approval phrase present", approvalLive, `TRADING_LIVE_APPROVAL must exactly equal '${LIVE_TRADING_APPROVAL_PHRASE}'.`),
    buildCheck("kill-switch", "Kill switch explicitly released", !killSwitch.blocksLive, "TRADING_KILL_SWITCH must remain true/unset until final release, then be explicitly false."),
    buildCheck("signer", "Trading signer configured", signerConfigured, `${SIGNER_ENV_KEY} must be present in the runtime environment, never committed or echoed.`),
    buildCheck("wallet-isolation", "Trading/payment/admin wallets isolated", walletsUnique, "wallet isolation requires TRADING_WALLET_ADDRESS, X402_PAYMENT_ADDRESS, and ADMIN_WALLET to be present and unique."),
    buildCheck("risk-limits", "Risk limits inside launch bounds", riskLimitsWithinBounds, "risk limits launch bounds: ETH_PER_TRADE <= 0.01, MAX_DAILY_LOSS_ETH <= 0.05, MAX_OPEN_POSITIONS <= 3, MIN_TRADE_SAFETY_SCORE >= 80."),
    buildCheck("base-rpc", "Base RPC configured", baseRpcConfigured, "BASE_RPC_URL or ALCHEMY_API_KEY must be configured."),
    buildCheck("x402", "x402 payment/network configured", x402PaymentConfigured && x402Network === "mainnet", "X402_PAYMENT_ADDRESS and X402_NETWORK=mainnet are required."),
  ];

  const blockers = checks
    .filter((check) => !check.passed)
    .map((check) => `[${check.id}] ${check.label}: ${check.detail}`);

  const canSubmitLiveTransactions = mode === "live"
    && !killSwitch.blocksLive
    && signerConfigured
    && approvalLive
    && walletsUnique
    && riskLimitsWithinBounds
    && baseRpcConfigured
    && x402PaymentConfigured
    && x402Network === "mainnet";

  return {
    generatedAt: new Date().toISOString(),
    mode,
    overallReady: canSubmitLiveTransactions,
    canSubmitLiveTransactions,
    approval: {
      exactPhraseRequired: LIVE_TRADING_APPROVAL_PHRASE,
      liveApproved: approvalLive,
    },
    secrets: {
      signerConfigured,
      signerValueRedacted: signerConfigured ? "configured:redacted" : "missing",
      forbiddenEchoes: [],
    },
    killSwitch,
    walletIsolation: {
      tradingWallet: maskAddress(tradingWalletRaw),
      x402PaymentWallet: maskAddress(x402WalletRaw),
      adminWallet: maskAddress(adminWalletRaw),
      isolated: walletsUnique,
    },
    riskLimits: {
      ethPerTrade,
      maxDailyLossEth,
      maxOpenPositions,
      minSafetyScore,
      withinBounds: riskLimitsWithinBounds,
    },
    chain: {
      baseRpcConfigured,
      x402Network,
      x402PaymentConfigured,
    },
    requiredChecks: checks,
    blockers,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const report = buildTradingLiveReadinessReport();
  console.log(JSON.stringify(report, null, 2));
  if (!report.overallReady) {
    process.exitCode = 1;
  }
}
