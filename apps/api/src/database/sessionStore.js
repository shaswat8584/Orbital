import { setInterval } from 'node:timers';
import session from 'express-session';
import prisma from './prisma.js';

const HOUR = 60 * 60 * 1000;

// Keeps cookie sessions in PostgreSQL, so they survive a restart and work across several servers.
// There is no touch(): the browser cookie has a fixed lifetime, so extending the row would do nothing.
export class PrismaSessionStore extends session.Store {
  constructor() {
    super();
    this.cleanup = setInterval(() => this.removeExpired(), HOUR);
    this.cleanup.unref();
  }

  get(sid, callback) {
    prisma.session.findUnique({ where: { sid } })
      .then((row) => (row && row.expiresAt > new Date() ? row.data : null))
      .then((data) => callback(null, data), callback);
  }

  set(sid, data, callback = () => {}) {
    const expiresAt = new Date(data.cookie?.expires || Date.now() + 24 * HOUR);
    // The cookie serializes itself through toJSON.
    const row = { data: JSON.parse(JSON.stringify(data)), expiresAt };
    prisma.session.upsert({ where: { sid }, update: row, create: { sid, ...row } })
      .then(() => callback(null), callback);
  }

  destroy(sid, callback = () => {}) {
    prisma.session.deleteMany({ where: { sid } }).then(() => callback(null), callback);
  }

  removeExpired() {
    return prisma.session.deleteMany({ where: { expiresAt: { lte: new Date() } } })
      .catch((err) => console.warn('Could not remove expired sessions:', err.message));
  }
}
