/**
 * Shared mock factories — use these in vi.mock() factory functions
 * or call directly in tests to get a pre-configured mock object.
 *
 * Usage:
 *   vi.mock('../lib/prisma.js', () => ({ default: createPrismaMock() }));
 *   vi.mock('@x402/express', () => createX402ExpressMock());
 */
import { vi } from 'vitest';
import {
  TEST_PAYMENT_ADDRESS,
  TEST_ADMIN_WALLET,
  TEST_NETWORK_CONFIG,
} from './fixtures.js';

/**
 * Creates a mock Prisma client with jest-style spy functions for
 * all model operations used by the server routes.
 */
export function createPrismaMock() {
  return {
    agent: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null),
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({}),
      update: vi.fn().mockResolvedValue({}),
      delete: vi.fn().mockResolvedValue({}),
      count: vi.fn().mockResolvedValue(0),
    },
    task: {
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue(null),
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({}),
      update: vi.fn().mockResolvedValue({}),
      count: vi.fn().mockResolvedValue(0),
    },
    payment: {
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn().mockResolvedValue({}),
    },
    message: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({}),
      update: vi.fn().mockResolvedValue({}),
      count: vi.fn().mockResolvedValue(0),
    },
  };
}

/**
 * Mock for `config.js` — prevents env-var throws at module load time.
 * Exports all values that route/middleware modules consume.
 */
export function createConfigMock() {
  return {
    NETWORK: TEST_NETWORK_CONFIG.caip2,
    payTo: TEST_PAYMENT_ADDRESS,
    ADMIN_WALLET: TEST_ADMIN_WALLET,
    networkConfig: TEST_NETWORK_CONFIG,
    networkType: 'testnet',
    FACILITATOR_URL: TEST_NETWORK_CONFIG.facilitator,
    cdpKey: null,
    x402Server: {},
    facilitatorClient: {},
    createAuthHeaders: vi.fn().mockResolvedValue({ Authorization: 'Bearer mock-jwt' }),
    NETWORKS: {
      testnet: TEST_NETWORK_CONFIG,
      mainnet: {
        caip2: 'eip155:8453',
        name: 'Base Mainnet',
        facilitator: 'https://api.cdp.coinbase.com/platform/v2/x402',
        requiresAuth: true,
      },
    },
  };
}

/**
 * Mock for `@x402/express` — simulates the payment middleware.
 *
 * By default the mock middleware passes all requests through (simulating
 * a paid request). Tests that want to verify the 402 flow should call
 * `mockX402Middleware402()` to reconfigure it.
 */
export function createX402ExpressMock() {
  return {
    paymentMiddleware: vi.fn(() => (_req: object, _res: object, next: () => void) => next()),
    x402ResourceServer: vi.fn().mockReturnValue({
      register: vi.fn().mockReturnThis(),
    }),
  };
}

/**
 * Creates a mock for `@x402/express` that returns 402 when no X-Payment
 * header is present — used to test the payment-required flow.
 */
export function createX402ExpressMock402() {
  type MockReq = { headers: Record<string, string | undefined> };
  type MockRes = { status: (c: number) => MockRes; json: (b: object) => void };
  type MockNext = () => void;

  return {
    paymentMiddleware: vi.fn(
      () => (req: MockReq, res: MockRes, next: MockNext) => {
        if (!req.headers['x-payment']) {
          res.status(402).json({
            x402Version: 2,
            error: 'Payment Required',
            accepts: [
              {
                scheme: 'exact',
                price: '$0.01',
                network: TEST_NETWORK_CONFIG.caip2,
                payTo: TEST_PAYMENT_ADDRESS,
              },
            ],
          });
          return;
        }
        next();
      },
    ),
    x402ResourceServer: vi.fn().mockReturnValue({
      register: vi.fn().mockReturnThis(),
    }),
  };
}

/**
 * Mock for `@x402/evm` — avoids importing actual EVM scheme logic.
 */
export function createX402EvmMock() {
  return {
    ExactEvmScheme: vi.fn().mockImplementation(() => ({})),
  };
}

/**
 * Mock for `@x402/core` — avoids network calls to the facilitator.
 */
export function createX402CoreMock() {
  return {
    HTTPFacilitatorClient: vi.fn().mockImplementation(() => ({
      verify: vi.fn().mockResolvedValue({ isValid: true }),
      settle: vi.fn().mockResolvedValue({ success: true }),
    })),
  };
}

/**
 * Mock for `@coinbase/cdp-sdk/auth` — avoids real JWT generation.
 */
export function createCdpSdkAuthMock() {
  return {
    generateJwt: vi.fn().mockResolvedValue('mock.jwt.token'),
  };
}

/**
 * Mock for `@sentry/node` — suppresses telemetry calls during tests.
 */
export function createSentryMock() {
  return {
    init: vi.fn(),
    captureException: vi.fn(),
    captureMessage: vi.fn(),
    setUser: vi.fn(),
    expressIntegration: vi.fn().mockReturnValue({}),
    setupExpressErrorHandler: vi.fn(),
  };
}
