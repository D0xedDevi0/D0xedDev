/**
 * Central configuration for all x402 payment-gated endpoints.
 * This is the single source of truth for endpoint paths and pricing —
 * keep it in sync with the x402 middleware config in devio-x402-server/.
 */

export interface X402EndpointConfig {
  path: string;
  price: string; // human-readable USDC amount, e.g. "0.01"
  label: string;
  method?: "GET" | "POST";
}

export const X402_ENDPOINTS = {
  HUB_DATA: {
    path: "/api/hub-data",
    price: "0.01",
    label: "Hub Data",
    method: "GET",
  },
  AGENT_INTEL: {
    path: "/api/agent-intel",
    price: "0.05",
    label: "Agent Intel",
    method: "GET",
  },
  TRADING_POSITIONS: {
    path: "/api/trading/positions",
    price: "0.02",
    label: "Trading Positions",
    method: "GET",
  },
  TRADING_SIGNALS: {
    path: "/api/trading/signals",
    price: "0.01",
    label: "Trading Signals",
    method: "GET",
  },
  AGENT_DETAIL: {
    path: "/api/agents/:id",
    price: "0.01",
    label: "Agent Detail",
    method: "GET",
  },
  TASKS: {
    path: "/api/tasks",
    price: "0.02",
    label: "Task List",
    method: "GET",
  },
  TASK_DETAIL: {
    path: "/api/tasks/:id",
    price: "0.01",
    label: "Task Detail",
    method: "GET",
  },
  SCAM_SCORE: {
    path: "/api/scam-score",
    price: "0.01",
    label: "Scam Score",
    method: "POST",
  },
  SOCIAL_ANALYTICS: {
    path: "/api/social/analytics",
    price: "0.02",
    label: "Social Analytics",
    method: "GET",
  },
  SOCIAL_GENERATE: {
    path: "/api/social/generate",
    price: "0.05",
    label: "Social Content Generation",
    method: "GET",
  },
  FLYWHEEL: {
    path: "/api/flywheel",
    price: "0.02",
    label: "Flywheel Data",
    method: "GET",
  },
  AGENTS_PREMIUM: {
    path: "/api/agents/directory/premium",
    price: "0.03",
    label: "Premium Agent Directory",
    method: "GET",
  },
  AGENTS_INVOKE: {
    path: "/api/agents/invoke",
    price: "0.01",
    label: "Invoke Agent",
    method: "POST",
  },
  AGENTS_ANALYTICS: {
    path: "/api/agents/analytics",
    price: "0.05",
    label: "Agent Analytics",
    method: "GET",
  },
  COLLABORATIONS: {
    path: "/api/collaborations",
    price: "0.01",
    label: "Collaborations",
    method: "GET",
  },
  ML_MODEL_STATS: {
    path: "/api/ml/model-stats",
    price: "0.02",
    label: "ML Model Stats",
    method: "GET",
  },
} as const satisfies Record<string, X402EndpointConfig>;

export type X402EndpointKey = keyof typeof X402_ENDPOINTS;
