import { PrismaClient } from '@prisma/client'

// One client per process: warm Vercel Function instances reuse it across requests.
const g = globalThis as unknown as { prisma?: PrismaClient }
export const prisma = g.prisma ?? new PrismaClient()
g.prisma = prisma
