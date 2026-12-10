import express, { Express, Request, Response } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { config } from './config/index.js';
import { requestLogger } from './middleware/requestLogger.js';
import { errorHandler } from './middleware/errorHandler.js';
import apiRouter from './routes/index.js';

export function createApp(): Express {
  const app = express();

  // Respect reverse proxy headers (X-Forwarded-For / X-Forwarded-Proto) on Render / Vercel / Nginx
  app.set('trust proxy', 1);

  // Security headers
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  // Strict credentialed CORS origin allowlist (never allows wildcard with credentials)
  app.use(
    cors({
      origin(requestOrigin, callback) {
        if (!requestOrigin) {
          return callback(null, true);
        }
        try {
          const parsed = new URL(requestOrigin);
          const normalized = parsed.origin;
          const isExplicitlyAllowed = config.corsOrigins.includes(normalized);
          const isLocalDevOrigin =
            config.env !== 'production' &&
            (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');

          if (isExplicitlyAllowed || isLocalDevOrigin) {
            return callback(null, true);
          }
          return callback(null, false);
        } catch {
          return callback(null, false);
        }
      },
      credentials: true,
    })
  );

  // Cookie parsing
  app.use(cookieParser());

  // Body parsing (bounded 1 MB JSON payload while multipart photo uploads stream up to 10 MB via multer)
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // Logging
  app.use(requestLogger);

  // Root welcome ping
  app.get('/', (req: Request, res: Response) => {
    res.json({
      name: 'Streetlight Care API',
      community: 'Macche, Belagavi',
      version: '0.1.0',
      apiDocs: `${config.apiPrefix}/health`,
    });
  });

  // Mount API router
  app.use(config.apiPrefix, apiRouter);

  // 404 handler
  app.use((req: Request, res: Response) => {
    res.status(404).json({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: `Route ${req.method} ${req.originalUrl} not found`,
      },
    });
  });

  // Centralized Error handler
  app.use(errorHandler);

  return app;
}
