import { createApp } from './app.js';
import { config, validateProductionConfig } from './config/index.js';
import { checkDbConnection } from './database/pool.js';
import { getPrivateStorageProvider } from './services/storage/storageProvider.js';

async function bootstrap() {
  const validation = validateProductionConfig();
  for (const warn of validation.warnings) {
    console.warn(`[Config Warning] ${warn}`);
  }
  if (!validation.valid) {
    for (const err of validation.errors) {
      console.error(`[Config Error] ${err}`);
    }
    throw new Error('Production configuration validation failed. Refusing insecure startup.');
  }

  // Initialize configured private storage provider
  const storage = getPrivateStorageProvider();
  try {
    await storage.ensureReady();
    console.log(`[Storage] Initialized private storage provider: ${storage.providerName}`);
  } catch (err) {
    console.warn('[Storage Warning] Storage initialization degraded:', err instanceof Error ? err.message : err);
  }

  // Check database readiness
  const dbStatus = await checkDbConnection();
  if (dbStatus.connected) {
    console.log(`[Database] PostgreSQL connected successfully (latency: ${dbStatus.latencyMs}ms)`);
  } else {
    console.warn(`[Database] PostgreSQL not connected: ${dbStatus.message}`);
    console.warn(`[Database] System running in degraded mode.`);
  }

  const app = createApp();

  const server = app.listen(config.port, () => {
    console.log(`====================================================`);
    console.log(` Streetlight Care API Server`);
    console.log(` Community: ${config.community.name}`);
    console.log(` Environment: ${config.env}`);
    console.log(` Storage Provider: ${storage.providerName}`);
    console.log(` Server Port: ${config.port}`);
    console.log(` Health Endpoint: ${config.apiPrefix}/health`);
    console.log(`====================================================`);
  });

  const shutdown = () => {
    console.log('[Server] Gracefully shutting down...');
    server.close(() => {
      console.log('[Server] HTTP server closed.');
      process.exit(0);
    });
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

bootstrap().catch((err) => {
  console.error('[Bootstrap Error] Failed to start API:', err);
  process.exit(1);
});
