import { PrismaClient } from '@prisma/client';

// Singleton Prisma client to avoid connection exhaustion in long-running servers
const prisma = new PrismaClient();

export default prisma;
