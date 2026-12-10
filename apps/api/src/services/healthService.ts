import { checkDbConnection } from '../database/pool.js';
import { getPrivateStorageProvider } from './storage/storageProvider.js';
import { config } from '../config/index.js';
import { HealthCheckResponse } from '@streetlight-care/shared';
import { getAiConfig } from './ai/aiConfig.js';
import { probeLocalAiServiceHealth } from './ai/providers/localPythonVisionProvider.js';

const START_TIME = Date.now();

export async function getSystemHealth(): Promise<HealthCheckResponse> {
  const dbStatus = await checkDbConnection();

  const storageHealth = await getPrivateStorageProvider().checkHealth();

  const aiCfg = getAiConfig();
  const localAi = await probeLocalAiServiceHealth(aiCfg);
  const aiStatus: 'ready' | 'degraded' =
    aiCfg.providerMode === 'MOCK_TEST' ||
    (aiCfg.providerMode === 'REAL_LOCAL' && localAi.reachable && localAi.modelsLoaded)
      ? 'ready'
      : 'degraded';

  const isDegraded = !dbStatus.connected || !storageHealth.accessible;

  return {
    status: isDegraded ? 'degraded' : 'healthy',
    version: '0.1.0',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor((Date.now() - START_TIME) / 1000),
    environment: config.env,
    services: {
      database: {
        status: dbStatus.connected ? 'connected' : 'disconnected',
        latencyMs: dbStatus.latencyMs,
        message: config.env === 'production' ? (dbStatus.connected ? 'connected' : 'unavailable') : dbStatus.message,
      },
      storage: {
        status: storageHealth.accessible ? 'accessible' : 'inaccessible',
        path: config.env === 'production' ? storageHealth.provider : storageHealth.location,
      },
      aiEngine: {
        provider: aiCfg.providerMode === 'REAL_LOCAL' ? 'real-local-onnx-cv-v1' : aiCfg.visionProvider,
        status: aiStatus,
      },
    },
  };
}
