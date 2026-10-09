import { Request, Response, NextFunction } from 'express';

interface AttemptRecord {
  count: number;
  firstAttempt: number;
  blockedUntil?: number;
}

const attempts = new Map<string, AttemptRecord>();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const BLOCK_DURATION_MS = 15 * 60 * 1000;

export function loginRateLimiter(req: Request, res: Response, next: NextFunction) {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const email = (req.body?.email || '').trim().toLowerCase();
  const key = `${ip}:${email}`;
  const now = Date.now();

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
      // Window expired, reset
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

export function clearRateLimit(ip: string, email: string) {
  const key = `${ip}:${email.trim().toLowerCase()}`;
  attempts.delete(key);
}
