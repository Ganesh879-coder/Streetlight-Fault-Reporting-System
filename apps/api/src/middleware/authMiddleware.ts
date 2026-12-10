import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { verifyAuthToken } from '../utils/security.js';
import { getCurrentUser } from '../services/authService.js';
import { User, UserRole } from '@streetlight-care/shared';
import { config } from '../config/index.js';
import { clearAuthCookieOptions } from '../controllers/authController.js';

declare global {
  namespace Express {
    interface Request {
      user?: User;
      sessionId?: string;
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  let token = req.cookies?.authToken;

  if (!token && req.headers.authorization?.startsWith('Bearer ')) {
    token = req.headers.authorization.slice(7).trim();
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      error: {
        code: 'UNAUTHENTICATED',
        message: 'Authentication required. Please log in.',
      },
    });
  }

  try {
    const payload = verifyAuthToken(token);

    // Recheck active session and fresh user state from PostgreSQL database
    const user = await getCurrentUser(payload.userId, payload.sessionId);

    if (!user) {
      // Clear invalid cookie with identical domain/sameSite/secure attributes
      res.clearCookie('authToken', clearAuthCookieOptions());
      return res.status(401).json({
        success: false,
        error: {
          code: 'SESSION_REVOKED_OR_EXPIRED',
          message: 'Your session has expired or been revoked. Please log in again.',
        },
      });
    }

    req.user = user;
    req.sessionId = payload.sessionId;
    next();
  } catch (err) {
    res.clearCookie('authToken', clearAuthCookieOptions());
    if (err instanceof jwt.TokenExpiredError) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'TOKEN_EXPIRED',
          message: 'Your authentication token has expired. Please log in again.',
        },
      });
    }

    return res.status(401).json({
      success: false,
      error: {
        code: 'INVALID_TOKEN',
        message: 'Invalid authentication token.',
      },
    });
  }
}

export function requireRole(allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHENTICATED',
          message: 'Authentication required.',
        },
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'Access denied: You do not possess the required permissions for this resource.',
        },
      });
    }

    next();
  };
}

export function validateOriginCsrf(req: Request, res: Response, next: NextFunction) {
  const mutatingMethods = ['POST', 'PUT', 'PATCH', 'DELETE'];
  if (!mutatingMethods.includes(req.method)) {
    return next();
  }

  const origin = req.headers.origin;
  if (!origin) {
    // Non-browser or direct curl/test requests might omit Origin; allowed for testing/API clients
    return next();
  }

  // Validate exact origin hostname against configured allowlist (never substring-match localhost or allow localhost in prod)
  try {
    const parsedOrigin = new URL(origin);
    const requestOrigin = parsedOrigin.origin;
    const isExplicitlyAllowed = config.corsOrigins.includes(requestOrigin);
    const isLocalDevOrigin =
      config.env !== 'production' &&
      (parsedOrigin.hostname === 'localhost' || parsedOrigin.hostname === '127.0.0.1');

    if (!isExplicitlyAllowed && !isLocalDevOrigin) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'CSRF_BLOCKED',
          message: 'Request origin blocked by cross-site request validation policy.',
        },
      });
    }
  } catch {
    return res.status(403).json({
      success: false,
      error: {
        code: 'CSRF_BLOCKED',
        message: 'Malformed request origin.',
      },
    });
  }

  next();
}
