import { Request, Response, NextFunction, RequestHandler } from 'express';
import { ZodType } from 'zod';

export function validateBody<T>(schema: ZodType<T>): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const payload = req.body && typeof req.body === 'object' ? req.body : {};
    const parsed = schema.safeParse(payload);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return res.status(400).json({
        success: false,
        error: firstIssue?.message || 'Dados da requisição inválidos.',
      });
    }

    req.body = parsed.data;
    return next();
  };
}

export function validateParams<T>(schema: ZodType<T>): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.params);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return res.status(400).json({
        success: false,
        error: firstIssue?.message || 'Parâmetros de rota inválidos.',
      });
    }

    req.params = parsed.data as Record<string, string>;
    return next();
  };
}

export function validateQuery<T>(schema: ZodType<T>): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return res.status(400).json({
        success: false,
        error: firstIssue?.message || 'Parâmetros de consulta inválidos.',
      });
    }

    res.locals.validatedQuery = parsed.data;
    return next();
  };
}
