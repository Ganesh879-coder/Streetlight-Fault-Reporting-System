import pg from 'pg';
import { config } from '../config/index.js';

const { Pool } = pg;

const sslConfig = config.database.ssl
  ? {
      rejectUnauthorized: config.database.sslRejectUnauthorized,
      ...(config.database.sslCa ? { ca: config.database.sslCa } : {}),
    }
  : false;

const sharedPoolSettings: pg.PoolConfig = {
  ssl: sslConfig,
  max: config.database.poolMax,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: config.database.connectionTimeoutMs,
  statement_timeout: config.database.statementTimeoutMs,
};

export const pool = new Pool(
  config.database.url
    ? {
        connectionString: config.database.url,
        ...sharedPoolSettings,
      }
    : {
        host: config.database.host,
        port: config.database.port,
        database: config.database.name,
        user: config.database.user,
        password: config.database.password,
        ...sharedPoolSettings,
      }
);

// Prevent unhandled error crashes from idle pool clients
pool.on('error', (err) => {
  console.error('[DB Pool Error] Unexpected idle client error:', err.message);
});

export interface DbStatus {
  connected: boolean;
  latencyMs?: number;
  message?: string;
}

export async function checkDbConnection(): Promise<DbStatus> {
  const start = Date.now();
  try {
    const client = await pool.connect();
    await client.query('SELECT 1');
    client.release();
    return {
      connected: true,
      latencyMs: Date.now() - start,
      message: 'PostgreSQL connection active',
    };
  } catch (err) {
    return {
      connected: false,
      message: err instanceof Error ? err.message : 'Unknown database error',
    };
  }
}
