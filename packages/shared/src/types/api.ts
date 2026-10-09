export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta?: Record<string, unknown>;
}

export interface HealthCheckResponse {
  status: 'healthy' | 'degraded' | 'unhealthy';
  version: string;
  timestamp: string;
  uptimeSeconds: number;
  environment: string;
  services: {
    database: {
      status: 'connected' | 'disconnected' | 'mocked' | 'unconfigured';
      latencyMs?: number;
      message?: string;
    };
    storage: {
      status: 'accessible' | 'inaccessible';
      path: string;
    };
    aiEngine: {
      provider: string;
      status: 'ready' | 'degraded';
    };
  };
}
