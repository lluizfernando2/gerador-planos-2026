import express, { Express, Request, Response } from 'express';
import helmet from 'helmet';
import path from 'path';
import { loadServerConfig, ServerConfig } from './config/env';
import { createApiRouter } from './routes/index';
import { globalErrorHandler } from './middleware/errorHandler';
import { CommentsService } from './services/commentsService';

export interface CreateAppOptions {
  config?: ServerConfig;
  commentsService?: CommentsService;
  skipFrontendAssets?: boolean;
}

export async function createApp(options: CreateAppOptions = {}): Promise<Express> {
  const config = options.config || loadServerConfig();
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy ? 1 : false);

  // Security headers configured safely for AI Studio preview iframe
  app.use(
    helmet({
      frameguard: false,
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: false,
      crossOriginOpenerPolicy: false,
    })
  );

  app.use('/api', createApiRouter({ config, commentsService: options.commentsService }));

  if (!options.skipFrontendAssets) {
    if (config.nodeEnv !== 'production') {
      const disableHmr = process.env.DISABLE_HMR === 'true';
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          ...(disableHmr ? { hmr: false, ws: false } : {}),
        },
        appType: 'spa',
      });
      app.locals.viteServer = vite;
      app.use(vite.middlewares);
    } else {
      const distPath = path.join(process.cwd(), 'dist');
      app.use(express.static(distPath));
      app.use((_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.use(globalErrorHandler);

  return app;
}
