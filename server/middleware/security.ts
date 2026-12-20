import cors from 'cors';
import { Request, Response, NextFunction, RequestHandler } from 'express';

function isSameHostOrigin(origin: string, req: Request): boolean {
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const forwardedHostRaw = req.headers['x-forwarded-host'];
    const forwardedHost = Array.isArray(forwardedHostRaw)
      ? forwardedHostRaw[0]
      : forwardedHostRaw;
    const requestHost = (forwardedHost || req.headers.host || '').split(',')[0].trim().toLowerCase();
    return Boolean(requestHost && originHost === requestHost);
  } catch {
    return false;
  }
}

export function createCorsMiddleware(allowedOrigins: string[]): RequestHandler {
  const originSet = new Set(allowedOrigins);

  return (req: Request, res: Response, next: NextFunction): void => {
    const middleware = cors({
      origin: (origin, callback) => {
        // Allow same-origin / server-to-server / curl requests without Origin header
        if (!origin) {
          return callback(null, true);
        }

        if (originSet.has(origin) || isSameHostOrigin(origin, req)) {
          return callback(null, true);
        }

        const corsError = new Error('Origem não autorizada pela política de CORS.') as Error & {
          status?: number;
        };
        corsError.status = 403;
        return callback(corsError);
      },
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      credentials: false,
      maxAge: 600,
    });

    middleware(req, res, next);
  };
}

/**
 * Applies API-safe security headers without conflicting with AI Studio iframe embedding
 * (never sets X-Frame-Options: SAMEORIGIN or deprecated X-XSS-Protection).
 */
export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cache-Control', 'no-store');
  next();
}
