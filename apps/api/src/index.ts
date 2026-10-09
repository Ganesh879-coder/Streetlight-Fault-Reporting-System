import { createApp } from './app.js';
import { config } from './config/index.js';
import { checkDbConnection } from './database/pool.js';
import fs from 'fs';

async function bootstrap() {
  // Ensure private storage directory exists
  if (!fs.existsSync(config.storage.dir)) {
    fs.mkdirSync(config.storage.dir, { recursive: true });
    console.log(`[Storage] Initialized private storage directory at: ${config.storage.dir}`);
  }

  // Check database readiness
  const dbStatus = await checkDbConnection();
  if (dbStatus.connected) {
    console.log(`[Database] PostgreSQL connected successfully (latency: ${dbStatus.latencyMs}ms)`);
  } else {
    console.warn(`[Database] PostgreSQL not connected: ${dbStatus.message}`);
    console.warn(`[Database] System running in degraded mode. Run 'docker compose up -d postgres' to start PostgreSQL.`);
  }

  const app = createApp();

  const server = app.listen(config.port, () => {
    console.log(`====================================================`);
    console.log(` Streetlight Care API Server`);
    console.log(` Community: ${config.community.name}`);
    console.log(` Environment: ${config.env}`);
    console.log(` Server URL: http://localhost:${config.port}`);
    console.log(` Health Endpoint: http://localhost:${config.port}${config.apiPrefix}/health`);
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
