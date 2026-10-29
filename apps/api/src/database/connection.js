import prisma from './prisma.js';

let isConnected = false;

export async function connectDB(retries = 3) {
  if (isConnected) {
    return prisma;
  }

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await prisma.$connect();
      isConnected = true;
      console.log('✅ Supabase PostgreSQL connected via Prisma');
      return prisma;
    } catch (error) {
      if (attempt === retries) {
        isConnected = false;
        console.error(`❌ Database connection error: ${error.message}`);
        throw error;
      }
      console.warn(`Database connection attempt ${attempt} failed, retrying in 1s...`);
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
}

export async function disconnectDB() {
  if (isConnected) {
    await prisma.$disconnect();
    isConnected = false;
    console.log('🔌 Database disconnected');
  }
}

export function getDatabaseStatus() {
  return isConnected ? 'connected' : 'disconnected';
}
