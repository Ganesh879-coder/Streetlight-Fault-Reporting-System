import { pool } from '../database/pool.js';
import {
  hashPassword,
  verifyPassword,
  hashToken,
  generateSessionToken,
  signAuthToken,
  verifyAuthToken,
} from '../utils/security.js';
import {
  User,
  UserRole,
  RegisterUserInput,
  LoginUserInput,
} from '@streetlight-care/shared';

export interface AuthResult {
  user: User;
  token: string;
}

export class AuthError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 400, code = 'AUTH_ERROR') {
    super(message);
    this.name = 'AuthError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export async function registerResident(
  input: RegisterUserInput,
  meta: { userAgent?: string; ipAddress?: string }
): Promise<AuthResult> {
  const normalizedEmail = input.email.trim().toLowerCase();

  // 1. Check duplicate email
  const existing = await pool.query('SELECT id FROM users WHERE email = $1', [normalizedEmail]);
  if (existing.rows.length > 0) {
    throw new AuthError('An account with this email address already exists', 409, 'DUPLICATE_EMAIL');
  }

  // 2. Hash password securely
  const passwordHash = await hashPassword(input.password);

  // 3. Security Invariant: Always force role to RESIDENT on registration
  const role = UserRole.RESIDENT;

  // 4. Insert user
  const userResult = await pool.query(
    `INSERT INTO users (email, password_hash, full_name, phone, role, is_active)
     VALUES ($1, $2, $3, $4, $5, TRUE)
     RETURNING id, email, full_name, phone, role, is_active, created_at, updated_at`,
    [
      normalizedEmail,
      passwordHash,
      input.fullName.trim(),
      input.phone?.trim() || null,
      role,
    ]
  );

  const row = userResult.rows[0];
  const user: User = {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    phone: row.phone || undefined,
    role: row.role as UserRole,
    isActive: row.is_active,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };

  if (user.role === UserRole.TECHNICIAN) {
    const techRes = await pool.query('SELECT id FROM technicians WHERE user_id = $1 LIMIT 1', [user.id]);
    if (techRes.rows[0]?.id) {
      user.technicianId = techRes.rows[0].id;
    }
  }

  // 5. Create server-side session
  const rawSessionToken = generateSessionToken();
  const tokenHash = hashToken(rawSessionToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

  const sessionResult = await pool.query(
    `INSERT INTO sessions (user_id, token_hash, user_agent, ip_address, expires_at)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [
      user.id,
      tokenHash,
      meta.userAgent || null,
      meta.ipAddress || null,
      expiresAt,
    ]
  );

  const sessionId = sessionResult.rows[0].id;
  const token = signAuthToken({
    userId: user.id,
    sessionId,
    role: user.role,
  });

  return { user, token };
}

export async function loginUser(
  input: LoginUserInput,
  meta: { userAgent?: string; ipAddress?: string }
): Promise<AuthResult> {
  const normalizedEmail = input.email.trim().toLowerCase();

  // 1. Fetch user by email
  const result = await pool.query(
    `SELECT id, email, password_hash, full_name, phone, role, is_active, created_at, updated_at
     FROM users WHERE email = $1`,
    [normalizedEmail]
  );

  if (result.rows.length === 0) {
    throw new AuthError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const row = result.rows[0];

  if (!row.is_active) {
    throw new AuthError('This account has been deactivated. Please contact support.', 403, 'ACCOUNT_DEACTIVATED');
  }

  // 2. Verify password with bcrypt
  const validPassword = await verifyPassword(input.password, row.password_hash);
  if (!validPassword) {
    throw new AuthError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const user: User = {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    phone: row.phone || undefined,
    role: row.role as UserRole,
    isActive: row.is_active,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };

  if (user.role === UserRole.TECHNICIAN) {
    const techRes = await pool.query('SELECT id FROM technicians WHERE user_id = $1 LIMIT 1', [user.id]);
    if (techRes.rows[0]?.id) {
      user.technicianId = techRes.rows[0].id;
    }
  }

  // 3. Create server-side session
  const rawSessionToken = generateSessionToken();
  const tokenHash = hashToken(rawSessionToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const sessionResult = await pool.query(
    `INSERT INTO sessions (user_id, token_hash, user_agent, ip_address, expires_at)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [
      user.id,
      tokenHash,
      meta.userAgent || null,
      meta.ipAddress || null,
      expiresAt,
    ]
  );

  const sessionId = sessionResult.rows[0].id;
  const token = signAuthToken({
    userId: user.id,
    sessionId,
    role: user.role,
  });

  return { user, token };
}

export async function logoutUser(token: string): Promise<void> {
  try {
    const payload = verifyAuthToken(token);
    if (payload.sessionId) {
      await pool.query(
        'UPDATE sessions SET is_revoked = TRUE, updated_at = NOW() WHERE id = $1',
        [payload.sessionId]
      );
    }
  } catch {
    // Silently handle expired or invalid token during logout
  }
}

export async function getCurrentUser(userId: string, sessionId: string): Promise<User | null> {
  // 1. Verify session validity and revocation in DB
  const sessionRes = await pool.query(
    'SELECT is_revoked, expires_at FROM sessions WHERE id = $1 AND user_id = $2',
    [sessionId, userId]
  );

  if (sessionRes.rows.length === 0) {
    return null;
  }

  const session = sessionRes.rows[0];
  if (session.is_revoked || new Date(session.expires_at) < new Date()) {
    return null;
  }

  // 2. Fetch fresh user role and details from DB (plus optional linked technicianId)
  const userRes = await pool.query(
    `SELECT u.id, u.email, u.full_name, u.phone, u.role, u.is_active, u.created_at, u.updated_at,
            t.id AS technician_id
     FROM users u
     LEFT JOIN technicians t ON t.user_id = u.id
     WHERE u.id = $1`,
    [userId]
  );

  if (userRes.rows.length === 0) {
    return null;
  }

  const row = userRes.rows[0];
  if (!row.is_active) {
    return null;
  }

  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    phone: row.phone || undefined,
    role: row.role as UserRole,
    isActive: row.is_active,
    technicianId: row.technician_id || undefined,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

/**
 * Updates an authenticated user's profile details and optional password
 */
export async function updateProfile(
  userId: string,
  input: { fullName?: string; phone?: string; currentPassword?: string; newPassword?: string }
): Promise<User> {
  const userRes = await pool.query('SELECT * FROM users WHERE id = $1', [userId]);
  if (userRes.rows.length === 0) {
    throw new AuthError('User account not found', 404, 'USER_NOT_FOUND');
  }
  const user = userRes.rows[0];

  // If changing password, verify current password first
  if (input.newPassword) {
    if (!input.currentPassword) {
      throw new AuthError('Current password is required to set a new password', 400, 'PASSWORD_REQUIRED');
    }
    const isValid = await verifyPassword(input.currentPassword, user.password_hash);
    if (!isValid) {
      throw new AuthError('Current password is incorrect', 401, 'INVALID_CREDENTIALS');
    }
    const newHash = await hashPassword(input.newPassword);
    await pool.query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [newHash, userId]);
  }

  // Update fullName and phone if provided
  const fullName = input.fullName !== undefined ? input.fullName.trim() : user.full_name;
  const phone = input.phone !== undefined ? (input.phone ? input.phone.trim() : null) : user.phone;

  const updateRes = await pool.query(
    'UPDATE users SET full_name = $1, phone = $2, updated_at = NOW() WHERE id = $3 RETURNING *',
    [fullName, phone, userId]
  );
  const row = updateRes.rows[0];

  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    phone: row.phone || undefined,
    role: row.role as UserRole,
    isActive: row.is_active,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}
