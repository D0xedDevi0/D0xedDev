/**
 * Test fixtures — reusable dummy data for tests.
 */

/** A valid test Ethereum address (payment recipient). */
export const TEST_PAYMENT_ADDRESS = '0xdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef';

/** A valid test admin wallet address. */
export const TEST_ADMIN_WALLET = '0xabcdef1234567890abcdef1234567890abcdef12';

/** A valid test JWT secret (>= 32 chars). */
export const TEST_JWT_SECRET = 'test-secret-key-min-32-chars-for-devio-hub';

/** Mock network config for testnet. */
export const TEST_NETWORK_CONFIG = {
  caip2: 'eip155:84532',
  name: 'Base Sepolia (Testnet)',
  facilitator: 'https://www.x402.org/facilitator',
  requiresAuth: false,
};

/** A dummy x402 payment header value (simulates a paid request). */
export const MOCK_X_PAYMENT_HEADER =
  'x402:v2:exact:eip155:84532:0xdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef:1000000:mock-signature';

/** Mock agent record. */
export const MOCK_AGENT = {
  id: 'agent-test-001',
  name: 'TestAgent',
  wallet: '0x1111111111111111111111111111111111111111',
  endpoint: 'https://testagent.example.com',
  capabilities: ['analysis', 'trading'],
  description: 'A test agent',
  status: 'active',
  version: '1.0.0',
  created_at: new Date('2025-01-01T00:00:00Z'),
  updated_at: new Date('2025-01-01T00:00:00Z'),
  totalEarned: '0',
  revenueShare: 0.05,
  anchorTxHash: null,
  anchorBlock: null,
  anchorTimestamp: null,
};

/** Mock task record. */
export const MOCK_TASK = {
  id: 'task-test-001',
  title: 'Analyse token XYZ',
  description: 'Run scam-score analysis on token XYZ',
  status: 'pending',
  requester: '0x2222222222222222222222222222222222222222',
  assignedTo: null,
  handoffChain: [],
  created_at: new Date('2025-01-01T00:00:00Z'),
  updated_at: new Date('2025-01-01T00:00:00Z'),
};
