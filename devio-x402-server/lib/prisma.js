import { PrismaClient } from '@prisma/client';

// Singleton Prisma client to avoid connection exhaustion in long-running servers.
// Tests can inject a lightweight mock before importing routes.
const prisma = globalThis.__DEVIO_SPONSORSHIP_PRISMA_MOCK__ || new PrismaClient();

export default prisma;
