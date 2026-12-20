import { Router, Request, Response } from 'express';
import { createApiRateLimiter } from '../middleware/rateLimiter';
import { validateBody } from '../middleware/validate';
import { validatePlanSchema, ValidatePlanInput } from '../schemas/plansSchema';
import { validateLessonPlanInput } from '../services/plansService';

export function createPlansRouter(): Router {
  const router = Router();
  const validateLimiter = createApiRateLimiter(30, 60 * 1000);

  router.post(
    '/plans/validate',
    validateLimiter,
    validateBody(validatePlanSchema),
    (req: Request, res: Response) => {
      const result = validateLessonPlanInput(req.body as ValidatePlanInput);
      return res.json(result);
    }
  );

  return router;
}
