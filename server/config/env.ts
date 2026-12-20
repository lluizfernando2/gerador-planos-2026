import path from 'path';

export interface ServerConfig {
  port: number;
  host?: string;
  nodeEnv: string;
  corsOrigins: string[];
  trustProxy: boolean;
  commentsFilePath: string;
  maxComments: number;
}

function getCliArg(flagName: string): string | undefined {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === flagName && i + 1 < args.length) {
      return args[i + 1];
    }
    if (arg.startsWith(`${flagName}=`)) {
      return arg.slice(flagName.length + 1);
    }
  }
  return undefined;
}

function parseValidPort(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const parsed = parseInt(raw, 10);
  if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) {
    return parsed;
  }
  return undefined;
}

function normalizeOrigin(urlOrOrigin: string | undefined): string | undefined {
  if (!urlOrOrigin) return undefined;
  const trimmed = urlOrOrigin.trim();
  if (!trimmed) return undefined;
  try {
    return new URL(trimmed).origin;
  } catch {
    return undefined;
  }
}

export function loadServerConfig(): ServerConfig {
  const cliPort = parseValidPort(getCliArg('--port'));
  const envPort = parseValidPort(process.env.PORT);
  const nginxPort = parseValidPort(process.env.NGINX_PORT);
  const defaultAppPort = parseValidPort(process.env.DEFAULT_APP_PORT) ?? 3000;

  // In container environments where PORT is bound to Nginx (e.g. 8080) and Nginx proxies
  // to DEFAULT_APP_PORT (3000), prefer --port or DEFAULT_APP_PORT instead of colliding with Nginx.
  const resolvedEnvPort =
    envPort !== undefined && nginxPort !== undefined && envPort === nginxPort
      ? defaultAppPort
      : envPort;

  const port = cliPort ?? resolvedEnvPort ?? defaultAppPort;
  const host = getCliArg('--host') || process.env.HOST || '0.0.0.0';
  const nodeEnv = process.env.NODE_ENV || 'development';

  const rawOrigins = process.env.CORS_ORIGINS || 'http://localhost:3000,http://127.0.0.1:3000';
  const originSet = new Set(
    rawOrigins
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean)
  );

  const appOrigin = normalizeOrigin(process.env.APP_URL);
  if (appOrigin) originSet.add(appOrigin);

  const viteAppOrigin = normalizeOrigin(process.env.VITE_APP_URL);
  if (viteAppOrigin) originSet.add(viteAppOrigin);

  const trustProxy = (process.env.TRUST_PROXY ?? 'true').toLowerCase() === 'true';
  const commentsFilePath =
    process.env.COMMENTS_FILE_PATH || path.join(process.cwd(), 'data', 'comments.json');

  return {
    port,
    host,
    nodeEnv,
    corsOrigins: Array.from(originSet),
    trustProxy,
    commentsFilePath,
    maxComments: 500,
  };
}
