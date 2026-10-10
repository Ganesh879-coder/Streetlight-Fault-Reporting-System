import dotenv from 'dotenv';
import { DEFAULT_AI_CONFIG } from '@streetlight-care/shared';

dotenv.config();

export interface AiConfig {
  visionProvider: 'mock' | 'openai' | 'gemini' | 'none';
  visionApiKey: string;
  visionModel: string;
  authenticityProvider: 'mock' | 'sightengine' | 'none';
  sightengineApiUser: string;
  sightengineApiSecret: string;
  externalProcessingEnabled: boolean;
  timeoutMs: number;
  maxRetries: number;
  duplicateRadiusMeters: number;
  duplicatePhashThreshold: number;
}

export function getAiConfig(): AiConfig {
  const visionProviderRaw = (process.env.AI_VISION_PROVIDER || process.env.AI_PROVIDER || 'mock').toLowerCase();
  const visionProvider: 'mock' | 'openai' | 'gemini' | 'none' =
    visionProviderRaw === 'openai' || visionProviderRaw === 'gemini' || visionProviderRaw === 'none'
      ? visionProviderRaw
      : 'mock';

  const authenticityProviderRaw = (process.env.AI_AUTHENTICITY_PROVIDER || 'mock').toLowerCase();
  const authenticityProvider: 'mock' | 'sightengine' | 'none' =
    authenticityProviderRaw === 'sightengine' || authenticityProviderRaw === 'none'
      ? authenticityProviderRaw
      : 'mock';

  const externalProcessingEnabled =
    process.env.AI_EXTERNAL_PROCESSING_ENABLED === 'true' ||
    process.env.AI_EXTERNAL_PROCESSING_ENABLED === '1';

  const timeoutMs = parseInt(process.env.AI_ANALYSIS_TIMEOUT_MS || '', 10) || DEFAULT_AI_CONFIG.ANALYSIS_TIMEOUT_MS;
  const maxRetries = parseInt(process.env.AI_MAX_RETRIES || '', 10) || DEFAULT_AI_CONFIG.MAX_RETRIES;
  const duplicateRadiusMeters =
    parseFloat(process.env.AI_DUPLICATE_RADIUS_METERS || '') || DEFAULT_AI_CONFIG.DUPLICATE_RADIUS_METERS;
  const duplicatePhashThreshold =
    parseInt(process.env.AI_DUPLICATE_PHASH_THRESHOLD || '', 10) || DEFAULT_AI_CONFIG.DUPLICATE_PHASH_THRESHOLD;

  return {
    visionProvider,
    visionApiKey: process.env.AI_VISION_API_KEY || process.env.OPENAI_API_KEY || process.env.GEMINI_API_KEY || '',
    visionModel: process.env.AI_VISION_MODEL || (visionProvider === 'gemini' ? 'gemini-1.5-flash' : 'gpt-4o-mini'),
    authenticityProvider,
    sightengineApiUser: process.env.SIGHTENGINE_API_USER || '',
    sightengineApiSecret: process.env.SIGHTENGINE_API_SECRET || '',
    externalProcessingEnabled,
    timeoutMs,
    maxRetries,
    duplicateRadiusMeters,
    duplicatePhashThreshold,
  };
}
