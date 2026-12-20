import { Router, Request, Response, NextFunction } from 'express';
import { createApiRateLimiter } from '../middleware/rateLimiter';
import { validateBody, validateParams } from '../middleware/validate';
import {
  commentIdParamSchema,
  createCommentSchema,
  CreateCommentInput,
} from '../schemas/commentsSchema';
import {
  CommentNotFoundError,
  CommentsService,
  CommentValidationError,
} from '../services/commentsService';

export function createCommentsRouter(commentsService: CommentsService): Router {
  const router = Router();
  const postLimiter = createApiRateLimiter(10, 5 * 60 * 1000);
  const likeLimiter = createApiRateLimiter(30, 60 * 1000);

  router.get('/comments', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const comments = await commentsService.listComments();
      res.json({ success: true, comments });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/comments',
    postLimiter,
    validateBody(createCommentSchema),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const result = await commentsService.addComment(req.body as CreateCommentInput);
        res.status(201).json({
          success: true,
          comment: result.comment,
          comments: result.comments,
        });
      } catch (err) {
        if (err instanceof CommentValidationError) {
          return res.status(err.status).json({ success: false, error: err.message });
        }
        next(err);
      }
    }
  );

  router.post(
    '/comments/:id/like',
    likeLimiter,
    validateParams(commentIdParamSchema),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const updatedComments = await commentsService.likeComment(String(req.params.id));
        res.json({ success: true, comments: updatedComments });
      } catch (err) {
        if (err instanceof CommentNotFoundError) {
          return res.status(err.status).json({ success: false, error: err.message });
        }
        next(err);
      }
    }
  );

  return router;
}
