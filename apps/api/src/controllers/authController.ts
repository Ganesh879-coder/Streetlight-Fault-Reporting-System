import { Request, Response, NextFunction } from 'express';
import {
  RegisterUserSchema,
  LoginUserSchema,
  UpdateProfileSchema,
} from '@streetlight-care/shared';
import {
  registerResident,
  loginUser,
  logoutUser,
  updateProfile,
  AuthError,
} from '../services/authService.js';
import { clearRateLimit } from '../middleware/rateLimiter.js';
import { config } from '../config/index.js';

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: config.env === 'production',
  sameSite: 'lax' as const,
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  path: '/',
};

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const input = RegisterUserSchema.parse(req.body);
    const meta = {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip || req.socket.remoteAddress,
    };

    const result = await registerResident(input, meta);

    // Set secure HTTP-only cookie
    res.cookie('authToken', result.token, COOKIE_OPTIONS);

    return res.status(201).json({
      success: true,
      data: {
        user: result.user,
      },
      message: 'Account successfully registered.',
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return res.status(error.statusCode).json({
        success: false,
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }
    next(error);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const input = LoginUserSchema.parse(req.body);
    const meta = {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip || req.socket.remoteAddress,
    };

    const result = await loginUser(input, meta);

    // Reset rate limiter on successful authentication
    clearRateLimit(req.ip || 'unknown', input.email);

    // Set secure HTTP-only cookie
    res.cookie('authToken', result.token, COOKIE_OPTIONS);

    return res.status(200).json({
      success: true,
      data: {
        user: result.user,
      },
      message: 'Authentication successful.',
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return res.status(error.statusCode).json({
        success: false,
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }
    next(error);
  }
}

export async function logout(req: Request, res: Response) {
  let token = req.cookies?.authToken;
  if (!token && req.headers.authorization?.startsWith('Bearer ')) {
    token = req.headers.authorization.slice(7).trim();
  }

  if (token) {
    await logoutUser(token);
  }

  res.clearCookie('authToken', { path: '/' });

  return res.status(200).json({
    success: true,
    message: 'Logged out successfully.',
  });
}

export async function me(req: Request, res: Response) {
  // User is guaranteed to exist and be verified by requireAuth middleware
  return res.status(200).json({
    success: true,
    data: {
      user: req.user,
    },
  });
}

export async function updateProfileHandler(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' },
      });
    }

    const input = UpdateProfileSchema.parse(req.body);
    const updatedUser = await updateProfile(req.user.id, input);

    return res.status(200).json({
      success: true,
      data: { user: updatedUser },
      message: 'Profile updated successfully.',
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return res.status(error.statusCode).json({
        success: false,
        error: { code: error.code, message: error.message },
      });
    }
    next(error);
  }
}
