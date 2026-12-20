import rateLimit, { RateLimitRequestHandler } from 'express-rate-limit';

export function createApiRateLimiter(maxRequests: number, windowMs: number): RateLimitRequestHandler {
  return rateLimit({
    windowMs,
    limit: maxRequests,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      success: false,
      error: 'Muitas requisições enviadas em pouco tempo. Por favor, aguarde antes de tentar novamente.',
    },
  });
}
