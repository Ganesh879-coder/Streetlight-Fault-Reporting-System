import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { verifyAuthToken } from '../utils/security.js';
import { getCurrentUser } from '../services/authService.js';
import { User, UserRole } from '@streetlight-care/shared';
import { config } from '../config/index.js';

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
      // Clear invalid cookie
      res.clearCookie('authToken', { path: '/' });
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
    res.clearCookie('authToken', { path: '/' });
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

  // Validate origin against allowed origins
  try {
    const allowed = new URL(config.corsOrigin).origin;
    const requestOrigin = new URL(origin).origin;
    if (allowed !== requestOrigin && !requestOrigin.includes('localhost') && !requestOrigin.includes('127.0.0.1')) {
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
