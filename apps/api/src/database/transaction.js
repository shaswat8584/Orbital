import { setTimeout as delay } from 'node:timers/promises';
import prisma from './prisma.js';

// Only replay database work PostgreSQL rolled back. Keep external calls after commit.
export async function runTransaction(write, options) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.$transaction(write, options);
    } catch (err) {
      if (err.code !== 'P2034' || attempt >= 3) throw err;
      await delay(20 * attempt + Math.random() * 20);
    }
  }
}
