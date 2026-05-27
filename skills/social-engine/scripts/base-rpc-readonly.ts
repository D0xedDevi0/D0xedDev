import { buildBaseMcpDecisionReceipt, type BaseMcpDecisionReceipt } from './base-mcp-decision-receipts.js';

export type BaseReadOnlyRpcMethod =
  | 'eth_chainId'
  | 'eth_blockNumber'
  | 'eth_getBalance'
  | 'eth_getTransactionCount'
  | 'eth_getCode'
  | 'eth_call'
  | 'eth_getLogs'
  | 'eth_getBlockByNumber'
  | 'eth_getTransactionByHash'
  | 'eth_getTransactionReceipt';

export interface BaseReadOnlyRpcRequestInput {
  method: string;
  params?: unknown[];
  wallet?: string;
  summary?: string;
}

export interface BaseReadOnlyRpcRequest {
  chain: 'base';
  method: BaseReadOnlyRpcMethod;
  params: unknown[];
  receipt: BaseMcpDecisionReceipt;
  sideEffects: {
    onchainWrite: false;
    privateKeyCustody: false;
    autonomousExecution: false;
  };
}

export interface BaseReadOnlyRpcClientOptions {
  rpcUrl?: string;
  fetchImpl?: (input: string, init: { method: 'POST'; headers: Record<string, string>; body: string }) => Promise<{
    ok: boolean;
    status?: number;
    json: () => Promise<unknown>;
  }>;
}

export interface BaseReadOnlyRpcResult<T = unknown> {
  result: T;
  receipt: BaseMcpDecisionReceipt;
}

const READ_ONLY_METHODS = new Set<BaseReadOnlyRpcMethod>([
  'eth_chainId',
  'eth_blockNumber',
  'eth_getBalance',
  'eth_getTransactionCount',
  'eth_getCode',
  'eth_call',
  'eth_getLogs',
  'eth_getBlockByNumber',
  'eth_getTransactionByHash',
  'eth_getTransactionReceipt',
]);

function assertBaseReadOnlyRpcMethod(method: string): asserts method is BaseReadOnlyRpcMethod {
  if (!READ_ONLY_METHODS.has(method as BaseReadOnlyRpcMethod)) {
    throw new Error('Read-only Base RPC layer rejects the requested method. Use a receipt-gated proposal path for writes.');
  }
}

export function buildBaseReadOnlyRpcRequest(input: BaseReadOnlyRpcRequestInput): BaseReadOnlyRpcRequest {
  assertBaseReadOnlyRpcMethod(input.method);
  const receipt = buildBaseMcpDecisionReceipt({
    actionKind: input.method === 'eth_getBalance' || input.method === 'eth_getTransactionCount' ? 'read_wallet' : 'read_portfolio',
    summary: input.summary ?? `Read-only Base RPC call: ${input.method}`,
    wallet: input.wallet,
    chain: 'base',
    mcpTool: 'base_rpc_readonly',
    riskLevel: 'low',
    scamScreenStatus: 'not_run',
    requiresUserApproval: false,
    riskNotes: [
      `Allowed read-only JSON-RPC method: ${input.method}.`,
      'No transaction signing, raw transaction submission, or private key custody occurs in this path.',
    ],
  });

  return {
    chain: 'base',
    method: input.method,
    params: input.params ?? [],
    receipt,
    sideEffects: {
      onchainWrite: false,
      privateKeyCustody: false,
      autonomousExecution: false,
    },
  };
}

export function createBaseReadOnlyRpcClient(options: BaseReadOnlyRpcClientOptions = {}) {
  const rpcUrl = options.rpcUrl ?? process.env.BASE_RPC_URL ?? 'https://mainnet.base.org';
  const fetchImpl = options.fetchImpl ?? ((input, init) => fetch(input, init));

  return {
    async callReadOnly<T = unknown>(input: BaseReadOnlyRpcRequestInput): Promise<BaseReadOnlyRpcResult<T>> {
      const request = buildBaseReadOnlyRpcRequest(input);
      const response = await fetchImpl(rpcUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: request.method,
          params: request.params,
        }),
      });
      if (!response.ok) {
        throw new Error(`Base read-only RPC request failed with HTTP ${response.status ?? 'unknown'}`);
      }
      const payload = await response.json() as { result?: T; error?: { message?: string } };
      if (typeof payload !== 'object' || payload === null) {
        throw new Error('Base read-only RPC returned a malformed response (expected JSON object)');
      }
      if (payload.error) {
        throw new Error(`Base read-only RPC error: ${payload.error.message ?? 'unknown error'}`);
      }
      if (!('result' in payload)) {
        throw new Error('Base read-only RPC response missing both error and result fields');
      }
      return { result: payload.result as T, receipt: request.receipt };
    },
  };
}
