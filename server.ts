import { loadServerConfig } from './server/config/env';
import { createApp } from './server/app';

async function startServer() {
  const config = loadServerConfig();
  const host = config.host || '0.0.0.0';
  const app = await createApp({ config });

  const server = app.listen(config.port, host, () => {
    console.log(
      `Server running on http://localhost:${config.port} (NODE_ENV=${config.nodeEnv})`
    );
  });

  server.on('error', (err) => {
    console.error('Failed to bind server port:', err instanceof Error ? err.message : err);
    process.exit(1);
  });

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log('Shutting down server gracefully...');

    const forceExitTimer = setTimeout(() => {
      process.exit(0);
    }, 1500);
    forceExitTimer.unref();

    try {
      const viteServer = app.locals.viteServer as { close?: () => Promise<void> } | undefined;
      if (viteServer?.close) {
        await viteServer.close().catch(() => undefined);
      }
    } catch {
      // Ignore Vite shutdown errors
    }

    if (typeof server.closeAllConnections === 'function') {
      server.closeAllConnections();
    }

    server.close(() => {
      console.log('Server closed.');
      process.exit(0);
    });
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err instanceof Error ? err.message : err);
  process.exit(1);
});
