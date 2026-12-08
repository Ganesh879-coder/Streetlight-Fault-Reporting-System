import dotenv from 'dotenv';
import { DEFAULT_AI_CONFIG } from '@streetlight-care/shared';

dotenv.config();

export type AiProviderMode = 'REAL_LOCAL' | 'MOCK_TEST' | 'DISABLED';

export interface AiConfig {
  providerMode: AiProviderMode;
  visionProvider: 'real_local' | 'mock' | 'openai' | 'gemini' | 'none';
  visionApiKey: string;
  visionModel: string;
  aiServiceUrl: string;
  aiServiceToken: string;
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
  const explicitMode = (process.env.AI_PROVIDER_MODE || '').toUpperCase();
  const visionProviderRaw = (process.env.AI_VISION_PROVIDER || process.env.AI_PROVIDER || '').toLowerCase();

  let providerMode: AiProviderMode;
  if (explicitMode === 'REAL_LOCAL' || explicitMode === 'MOCK_TEST' || explicitMode === 'DISABLED') {
    providerMode = explicitMode;
  } else if (visionProviderRaw === 'real_local') {
    providerMode = 'REAL_LOCAL';
  } else if (visionProviderRaw === 'none') {
    providerMode = 'DISABLED';
  } else if (visionProviderRaw === 'mock' || process.env.NODE_ENV === 'test') {
    providerMode = 'MOCK_TEST';
  } else {
    providerMode = 'MOCK_TEST';
  }

  let visionProvider: 'real_local' | 'mock' | 'openai' | 'gemini' | 'none';
  if (providerMode === 'DISABLED') {
    visionProvider = 'none';
  } else if (providerMode === 'REAL_LOCAL') {
    visionProvider = 'real_local';
  } else if (visionProviderRaw === 'openai' || visionProviderRaw === 'gemini') {
    visionProvider = visionProviderRaw;
  } else {
    visionProvider = 'mock';
  }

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
    providerMode,
    visionProvider,
    visionApiKey: process.env.AI_VISION_API_KEY || process.env.OPENAI_API_KEY || process.env.GEMINI_API_KEY || '',
    visionModel:
      process.env.AI_VISION_MODEL ||
      (visionProvider === 'real_local'
        ? 'MobileNetV3-Small + SSDLite320-MobileNetV3-Large + OpenCV'
        : visionProvider === 'gemini'
        ? 'gemini-1.5-flash'
        : 'gpt-4o-mini'),
    aiServiceUrl: (process.env.AI_SERVICE_URL || DEFAULT_AI_CONFIG.AI_SERVICE_URL).replace(/\/+$/, ''),
    aiServiceToken: process.env.AI_SERVICE_SHARED_SECRET || '',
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
