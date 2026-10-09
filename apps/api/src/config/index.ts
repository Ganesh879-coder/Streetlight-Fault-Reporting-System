import dotenv from 'dotenv';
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

export const config = {
  env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '5000', 10),
  apiPrefix: process.env.API_PREFIX || '/api/v1',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',

  database: {
    url: process.env.DATABASE_URL,
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    name: process.env.DB_NAME || 'streetlight_care',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    ssl: process.env.DB_SSL === 'true',
  },

  jwt: {
    secret: process.env.JWT_SECRET || 'dev-secret-key-change-in-production-min-32-chars',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },

  storage: {
    dir: path.resolve(workspaceRoot, process.env.STORAGE_DIR || 'storage/private'),
    maxFileSizeMb: parseInt(process.env.MAX_UPLOAD_SIZE_MB || '10', 10),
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
