import { Router, Request, Response } from 'express';
import { ServerConfig } from '../config/env';

export function createHealthRouter(config: ServerConfig): Router {
  const router = Router();

  router.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({
      status: 'ok',
      system: 'Sistema Integrado de Gestão Curricular SP - 2026',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      env: config.nodeEnv,
    });
  });

  return router;
}
