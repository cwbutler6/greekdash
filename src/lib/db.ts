import { PrismaClient } from '@/generated/prisma';

/**
 * PrismaClient setup for Next.js with PostgreSQL
 * 
 * This implementation uses the official Prisma solution for the 
 * "prepared statement already exists" error in PostgreSQL + Prisma + Serverless.
 * 
 * Reference: https://www.prisma.io/docs/orm/prisma-client/setup-and-configuration/databases-connections
 */

// Add prisma to the NodeJS global type
declare global {
   
  var prisma: ReturnType<typeof getPrismaClient> | undefined;
}

// This is the official pattern recommended by Prisma for serverless environments
// with PostgreSQL to avoid the "prepared statement already exists" error

// Step 1: Define the PrismaClient creation function with proper settings
function getPrismaClient() {
  const databaseUrl = process.env.DATABASE_URL;
  
  // Create the client with proper settings
  const client = new PrismaClient({
    log: process.env.NODE_ENV === 'development' 
      ? ['query', 'info', 'warn', 'error']
      : ['error'],
    datasources: {
      db: { url: databaseUrl }
    },
    // Queries leave the password hash out, so no page or API response can send
    // it by accident. Sign-in code asks for it with `omit: { password: false }`.
    omit: {
      user: { password: true }
    }
  });
  
  return client;
}

// PrismaClient singleton pattern for Next.js
const prismaGlobal = global as unknown as { prisma: ReturnType<typeof getPrismaClient> };

// Assign the client based on environment
const prisma = prismaGlobal.prisma || getPrismaClient();

if (!prismaGlobal.prisma) {
  prismaGlobal.prisma = prisma;
}

// Handle clean disconnect
process.on('beforeExit', async () => {
  await prisma.$disconnect();
});

export { prisma };

// Export prisma as db as well to maintain backwards compatibility
export const db = prisma;
