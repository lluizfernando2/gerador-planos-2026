import { Router, Request, Response } from 'express';
import { createApiRateLimiter } from '../middleware/rateLimiter';
import { validateBody } from '../middleware/validate';
import { verifyPromptSchema, VerifyPromptInput } from '../schemas/aiSchema';
import { verifyPedagogicalPrompt } from '../services/aiService';

export function createAiRouter(): Router {
  const router = Router();
  const verifyLimiter = createApiRateLimiter(20, 60 * 1000);

  router.post(
    '/ai/verify-prompt',
    verifyLimiter,
    validateBody(verifyPromptSchema),
    (req: Request, res: Response) => {
      const { prompt } = req.body as VerifyPromptInput;
      const result = verifyPedagogicalPrompt(prompt);

      return res.json({
        success: true,
        ...result,
      });
    }
  );

  return router;
}
