import { PrismaClient } from '@prisma/client';

// Reuse a single client (avoids exhausting DB connections during hot reload).
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

export type TxClient = Parameters<Parameters<PrismaClient['$transaction']>[0]>[0];
