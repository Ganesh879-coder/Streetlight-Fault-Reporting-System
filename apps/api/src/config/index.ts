import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Calculate project root (c:/streetlight-fault-system)
const workspaceRoot = path.resolve(__dirname, '../../../..');
const explicitDbUrl = process.env.DATABASE_URL;
dotenv.config({ path: path.join(workspaceRoot, '.env') });
dotenv.config(); // fallback to local
if (explicitDbUrl) {
  process.env.DATABASE_URL = explicitDbUrl;
}

const DEFAULT_JWT_SECRETS = new Set([
  'dev-secret-key-change-in-production-min-32-chars',
  'super-secret-jwt-key-replace-in-production-min-32-chars',
]);

function parseOrigins(): string[] {
  const combined = [process.env.CORS_ORIGINS || '', process.env.CORS_ORIGIN || '']
    .join(',')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (combined.length === 0) {
    return ['http://localhost:5173'];
  }

  return Array.from(new Set(combined)).map((origin) => {
    try {
      return origin === '*' ? '*' : new URL(origin).origin;
    } catch {
      return origin.replace(/\/+$/, '');
    }
  });
}

function parseSameSite(): 'lax' | 'strict' | 'none' {
  const raw = (process.env.COOKIE_SAME_SITE || 'lax').toLowerCase().trim();
  if (raw === 'strict' || raw === 'none' || raw === 'lax') return raw;
  return 'lax';
}

function resolveDatabaseCa(rawCa?: string): string | undefined {
  const trimmed = rawCa?.trim();
  if (!trimmed) return undefined;

  if (trimmed.includes('-----BEGIN CERTIFICATE-----')) {
    return trimmed.replace(/\\n/g, '\n');
  }

  const candidatePaths = path.isAbsolute(trimmed)
    ? [trimmed]
    : [path.resolve(workspaceRoot, trimmed), path.resolve(process.cwd(), trimmed)];

  const foundPath = candidatePaths.find((p) => fs.existsSync(p));
  if (!foundPath) {
    throw new Error(`DB_SSL_CA certificate file not found: ${trimmed}`);
  }

  const pem = fs.readFileSync(foundPath, 'utf8');
  if (!pem.includes('-----BEGIN CERTIFICATE-----')) {
    throw new Error(`DB_SSL_CA file is not a valid PEM certificate: ${trimmed}`);
  }
  return pem;
}

const env = process.env.NODE_ENV || 'development';
const corsOrigins = parseOrigins();
const sameSite = parseSameSite();
// SameSite=None requires Secure=true in browsers; default Secure=true in production unless explicitly false with Lax/Strict
const cookieSecure =
  sameSite === 'none'
    ? true
    : process.env.COOKIE_SECURE !== undefined
      ? process.env.COOKIE_SECURE === 'true'
      : env === 'production';

export const config = {
  env,
  port: parseInt(process.env.PORT || '5000', 10),
  apiPrefix: process.env.API_PREFIX || '/api/v1',
  corsOrigin: corsOrigins[0],
  corsOrigins,

  cookie: {
    httpOnly: true,
    sameSite,
    secure: cookieSecure,
    domain: process.env.COOKIE_DOMAIN?.trim() || undefined,
    maxAgeMs: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  },

  database: {
    url: process.env.DATABASE_URL,
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    name: process.env.DB_NAME || 'streetlight_care',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    ssl: process.env.DB_SSL === 'true',
    sslRejectUnauthorized:
      process.env.DB_SSL_REJECT_UNAUTHORIZED !== undefined
        ? process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true'
        : process.env.DB_SSL === 'true',
    sslCa: resolveDatabaseCa(process.env.DB_SSL_CA),
    poolMax: parseInt(process.env.DB_POOL_MAX || '15', 10),
    connectionTimeoutMs: parseInt(process.env.DB_CONNECTION_TIMEOUT_MS || '5000', 10),
    statementTimeoutMs: parseInt(process.env.DB_STATEMENT_TIMEOUT_MS || '15000', 10),
  },

  jwt: {
    secret: process.env.JWT_SECRET || 'dev-secret-key-change-in-production-min-32-chars',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },

  storage: {
    provider: (process.env.STORAGE_PROVIDER || 'local').toLowerCase() === 'supabase' ? ('supabase' as const) : ('local' as const),
    dir: path.resolve(workspaceRoot, process.env.STORAGE_DIR || 'storage/private'),
    maxFileSizeMb: parseInt(process.env.MAX_UPLOAD_SIZE_MB || '10', 10),
    supabaseUrl: (process.env.SUPABASE_URL || '').replace(/\/+$/, ''),
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
    supabaseBucket: process.env.SUPABASE_STORAGE_BUCKET || 'private-evidence',
  },

  ai: {
    provider: process.env.AI_PROVIDER || 'mock',
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    confidenceThreshold: parseFloat(process.env.AI_CONFIDENCE_THRESHOLD || '0.65'),
  },

  community: {
    name: 'Macche, Belagavi',
    centerLat: parseFloat(process.env.COMMUNITY_CENTER_LAT || '15.8617'),
    centerLng: parseFloat(process.env.COMMUNITY_CENTER_LNG || '74.4578'),
    radiusKm: parseFloat(process.env.COMMUNITY_RADIUS_KM || '15.0'),
  },
};

export interface ProductionValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export function validateProductionConfig(overrides?: Partial<typeof config>): ProductionValidationResult {
  const cfg = { ...config, ...overrides };
  const errors: string[] = [];
  const warnings: string[] = [];

  if (cfg.env === 'production') {
    if (!cfg.jwt.secret || DEFAULT_JWT_SECRETS.has(cfg.jwt.secret) || cfg.jwt.secret.length < 32) {
      errors.push('JWT_SECRET must be set to a unique random secret (>= 32 chars) in production.');
    }
    if (!cfg.database.url && !process.env.DB_PASSWORD) {
      errors.push('DATABASE_URL (or DB_PASSWORD) must be explicitly configured in production.');
    }
    if (cfg.corsOrigins.includes('*')) {
      errors.push('Wildcard CORS origin (*) is forbidden when credentialed cookies are enabled.');
    }
    if (cfg.corsOrigins.length === 0) {
      errors.push('At least one trusted origin must be configured via CORS_ORIGIN / CORS_ORIGINS.');
    }
    if (cfg.storage.provider === 'local') {
      warnings.push('STORAGE_PROVIDER=local uses ephemeral container disks on stateless hosts; configure supabase storage before public production traffic.');
    }
    if (cfg.storage.provider === 'supabase' && (!cfg.storage.supabaseUrl || !cfg.storage.supabaseServiceRoleKey)) {
      errors.push('STORAGE_PROVIDER=supabase requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
    }
    if ((process.env.AI_PROVIDER_MODE || '').toUpperCase() === 'REAL_LOCAL') {
      if (!process.env.AI_SERVICE_URL) {
        errors.push('AI_PROVIDER_MODE=REAL_LOCAL requires AI_SERVICE_URL in production.');
      }
      if (!process.env.AI_SERVICE_SHARED_SECRET || process.env.AI_SERVICE_SHARED_SECRET.length < 16) {
        errors.push('AI_PROVIDER_MODE=REAL_LOCAL requires AI_SERVICE_SHARED_SECRET (>= 16 chars) in production.');
      }
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}
