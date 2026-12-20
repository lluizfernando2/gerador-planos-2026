import { Router, Request, Response } from 'express';
import { createApiRateLimiter } from '../middleware/rateLimiter';
import { validateQuery } from '../middleware/validate';
import { searchCurriculumQuerySchema, SearchCurriculumQuery } from '../schemas/curriculumSchema';
import { getCurriculumCatalog, normalizeCurriculumSearch } from '../services/curriculumService';

export function createCurriculumRouter(): Router {
  const router = Router();
  const searchLimiter = createApiRateLimiter(60, 60 * 1000);

  router.get('/curriculum/subjects', (_req: Request, res: Response) => {
    res.json(getCurriculumCatalog());
  });

  router.get(
    '/curriculum/search',
    searchLimiter,
    validateQuery(searchCurriculumQuerySchema),
    (_req: Request, res: Response) => {
      const validated = res.locals.validatedQuery as SearchCurriculumQuery;
      const result = normalizeCurriculumSearch(validated);

      res.json({
        success: true,
        ...result,
      });
    }
  );

  return router;
}
