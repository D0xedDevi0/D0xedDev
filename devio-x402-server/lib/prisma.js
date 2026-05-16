import { PrismaClient } from '@prisma/client';

function createDisabledPrismaClient(reason) {
  const disabledModel = new Proxy({}, {
    get(_target, prop) {
      if (typeof prop === 'symbol') return undefined;
      return async () => {
        throw new Error(`Database unavailable: ${reason}`);
      };
    },
  });

  return new Proxy({}, {
    get(_target, prop) {
      if (prop === '$connect' || prop === '$disconnect') return async () => undefined;
      if (typeof prop === 'symbol') return undefined;
      return disabledModel;
    },
  });
}

// Singleton Prisma client to avoid connection exhaustion in long-running servers.
// Tests can inject a lightweight mock before importing routes.
const prisma = globalThis.__DEVIO_SPONSORSHIP_PRISMA_MOCK__
  || (process.env.DATABASE_URL
    ? new PrismaClient()
    : createDisabledPrismaClient('DATABASE_URL is not configured'));

if (!process.env.DATABASE_URL && !globalThis.__DEVIO_SPONSORSHIP_PRISMA_MOCK__) {
  console.warn('⚠️ DATABASE_URL is not configured; DB-backed routes will return errors until configured.');
}

export default prisma;
