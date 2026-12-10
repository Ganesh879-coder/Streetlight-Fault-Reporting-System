import { Request, Response, NextFunction } from 'express';
import { config } from '../config/index.js';

interface AttemptRecord {
  count: number;
  firstAttempt: number;
  blockedUntil?: number;
}

const attempts = new Map<string, AttemptRecord>();
const regAttempts = new Map<string, AttemptRecord>();
const MAX_ATTEMPTS = 5;
const MAX_REG_ATTEMPTS = 25;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const BLOCK_DURATION_MS = 15 * 60 * 1000;
const MAX_TRACKED_KEYS = 5000;

function pruneExpired(store: Map<string, AttemptRecord>, now: number): void {
  if (store.size <= MAX_TRACKED_KEYS) return;
  for (const [k, v] of store.entries()) {
    if (now - v.firstAttempt > WINDOW_MS && (!v.blockedUntil || v.blockedUntil < now)) {
      store.delete(k);
    }
  }
}

export function loginRateLimiter(req: Request, res: Response, next: NextFunction) {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const email = (req.body?.email || '').trim().toLowerCase();
  const key = `${ip}:${email}`;
  const now = Date.now();
  pruneExpired(attempts, now);

  const record = attempts.get(key);

  if (record) {
    if (record.blockedUntil && record.blockedUntil > now) {
      const waitMinutes = Math.ceil((record.blockedUntil - now) / 60000);
      return res.status(429).json({
        success: false,
        error: {
          code: 'TOO_MANY_REQUESTS',
          message: `Too many login attempts. Please try again in ${waitMinutes} minute(s).`,
        },
      });
    }

    if (now - record.firstAttempt > WINDOW_MS) {
      attempts.set(key, { count: 1, firstAttempt: now });
    } else {
      record.count += 1;
      if (record.count > MAX_ATTEMPTS) {
        record.blockedUntil = now + BLOCK_DURATION_MS;
        return res.status(429).json({
          success: false,
          error: {
            code: 'TOO_MANY_REQUESTS',
            message: 'Too many login attempts. Account temporarily locked for 15 minutes.',
          },
        });
      }
    }
  } else {
    attempts.set(key, { count: 1, firstAttempt: now });
  }

  next();
}

export function registerRateLimiter(req: Request, res: Response, next: NextFunction) {
  if (config.env === 'test') {
    return next();
  }
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  pruneExpired(regAttempts, now);

  const record = regAttempts.get(ip);
  if (record) {
    if (now - record.firstAttempt > WINDOW_MS) {
      regAttempts.set(ip, { count: 1, firstAttempt: now });
    } else {
      record.count += 1;
      if (record.count > MAX_REG_ATTEMPTS) {
        return res.status(429).json({
          success: false,
          error: {
            code: 'TOO_MANY_REQUESTS',
            message: 'Too many registration attempts from this IP. Please try again shortly.',
          },
        });
      }
    }
  } else {
    regAttempts.set(ip, { count: 1, firstAttempt: now });
  }

  next();
}

export function clearRateLimit(ip: string, email: string) {
  const key = `${ip}:${email.trim().toLowerCase()}`;
  attempts.delete(key);
}
