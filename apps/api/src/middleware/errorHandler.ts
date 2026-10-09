import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  next: NextFunction
) {
  console.error(`[Error] ${req.method} ${req.url}:`, err);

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

  const isDev = process.env.NODE_ENV !== 'production';
  const errorMessage = err instanceof Error ? err.message : 'Internal Server Error';

  return res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: isDev ? errorMessage : 'An unexpected error occurred on the server',
      ...(isDev && err instanceof Error ? { stack: err.stack } : {}),
    },
  });
}
