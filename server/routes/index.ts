import express, { Router } from 'express';
import { ServerConfig } from '../config/env';
import { createCorsMiddleware, securityHeadersMiddleware } from '../middleware/security';
import { apiNotFoundHandler } from '../middleware/errorHandler';
import { createCommentsService, CommentsService } from '../services/commentsService';
import { createHealthRouter } from './healthRoutes';
import { createCommentsRouter } from './commentsRoutes';
import { createAiRouter } from './aiRoutes';
import { createCurriculumRouter } from './curriculumRoutes';
import { createPlansRouter } from './plansRoutes';

export interface ApiRouterOptions {
  config: ServerConfig;
  commentsService?: CommentsService;
}

export function createApiRouter({ config, commentsService }: ApiRouterOptions): Router {
  const router = Router();
  const resolvedCommentsService =
    commentsService || createCommentsService(config.commentsFilePath, config.maxComments);

  router.use(createCorsMiddleware(config.corsOrigins));
  router.use(securityHeadersMiddleware);
  router.use(express.json({ limit: '1mb' }));

  router.use(createHealthRouter(config));
  router.use(createCommentsRouter(resolvedCommentsService));
  router.use(createAiRouter());
  router.use(createCurriculumRouter());
  router.use(createPlansRouter());

  router.use(apiNotFoundHandler);

  return router;
}
