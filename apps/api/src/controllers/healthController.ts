import { Request, Response } from 'express';
import { getSystemHealth } from '../services/healthService.js';

export async function healthCheck(req: Request, res: Response) {
  const health = await getSystemHealth();
  const statusCode = health.status === 'unhealthy' ? 503 : 200;
  return res.status(statusCode).json({
    success: true,
    data: health,
  });
}
