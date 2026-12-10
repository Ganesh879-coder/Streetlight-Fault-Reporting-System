import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';

const PG_UNAVAILABLE_CODES = new Set(['ECONNREFUSED', '57P03', '08001', '08006', 'ETIMEDOUT']);

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  next: NextFunction
) {
  const isDev = process.env.NODE_ENV !== 'production';
  const errObj = err as any;
  const safeErrLog = isDev ? err : `${errObj?.code || errObj?.name || 'Error'}: ${errObj?.message || 'Internal error'}`;
  console.error(`[Error] ${req.method} ${req.url}:`, safeErrLog);

  if (err instanceof ZodError || (err && typeof err === 'object' && ('issues' in err || ('name' in err && err.name === 'ZodError')))) {
    const issues = (err as ZodError).issues || (err as ZodError).errors || [];
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request input validation failed',
        details: issues.map((e) => ({
          field: Array.isArray(e.path) ? e.path.join('.') : '',
          message: e.message,
        })),
      },
    });
  }

  // Multer upload limit & Express JSON body limit errors
  if (errObj?.code === 'LIMIT_FILE_SIZE' || errObj?.type === 'entity.too.large' || errObj?.status === 413) {
    return res.status(413).json({
      success: false,
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request payload exceeds the maximum permitted size.',
      },
    });
  }

  // Malformed JSON request payload
  if (err instanceof SyntaxError && errObj?.status === 400) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'MALFORMED_JSON',
        message: 'Request body contains invalid JSON syntax.',
      },
    });
  }

  // CORS origin rejection
  if (typeof errObj?.message === 'string' && errObj.message.includes('CORS')) {
    return res.status(403).json({
      success: false,
      error: {
        code: 'CORS_BLOCKED',
        message: 'Origin not permitted by server CORS policy.',
      },
    });
  }

  // Database connectivity unavailable
  if (errObj?.code && PG_UNAVAILABLE_CODES.has(String(errObj.code))) {
    return res.status(503).json({
      success: false,
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message: 'Service temporarily unavailable while reconnecting to the database.',
      },
    });
  }

  const errorMessage = err instanceof Error ? err.message : 'Internal Server Error';

  return res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: isDev ? errorMessage : 'An unexpected error occurred on the server.',
      ...(isDev && err instanceof Error ? { stack: err.stack } : {}),
    },
  });
}
