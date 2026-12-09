import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import type Database from 'better-sqlite3';
import { createAuthMiddleware, isDemoMode, type AuthedRequest } from './middleware/auth.ts';
import { globalErrorHandler, sendError } from './middleware/errorHandler.ts';
import { createAuthRouter } from './routes/auth.ts';
import { createPresentationsRouter } from './routes/presentations.ts';
import { createSlidesRouter } from './routes/slides.ts';
import { createSampleCopyForUser } from './db/seed.ts';
import { runSelfTests } from './services/selftestService.ts';

export interface CreateAppOptions {
  disableRateLimit?: boolean;
}

export function createApp(db: Database.Database, options: CreateAppOptions = {}) {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers (frameguard disabled so iframe preview environments render properly)
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      frameguard: false,
    })
  );

  // Strict origin-checked CORS with credentials (never wildcard *)
  const configuredOrigin = process.env.CLIENT_ORIGIN?.trim();
  const appUrlOrigin = (() => {
    try {
      return process.env.APP_URL ? new URL(process.env.APP_URL).origin : '';
    } catch {
      return '';
    }
  })();
  const sharedUrlOrigin = appUrlOrigin.startsWith('https://ais-dev-')
    ? appUrlOrigin.replace('https://ais-dev-', 'https://ais-pre-')
    : '';
  const isOriginAllowed = (origin: string, reqHost?: string | string[]): boolean => {
    const allowedOrigins = new Set<string>([
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'http://localhost:8080',
      'http://127.0.0.1:8080',
    ]);
    if (configuredOrigin) allowedOrigins.add(configuredOrigin);
    if (appUrlOrigin) allowedOrigins.add(appUrlOrigin);
    if (sharedUrlOrigin) allowedOrigins.add(sharedUrlOrigin);
    const hosts = Array.isArray(reqHost)
      ? reqHost
      : typeof reqHost === 'string'
        ? reqHost.split(',').map((h) => h.trim()).filter(Boolean)
        : [];
    for (const host of hosts) {
      allowedOrigins.add(`http://${host}`);
      allowedOrigins.add(`https://${host}`);
      const hostNoPort = host.split(':')[0];
      if (hostNoPort && hostNoPort !== host) {
        allowedOrigins.add(`http://${hostNoPort}`);
        allowedOrigins.add(`https://${hostNoPort}`);
      }
    }
    return allowedOrigins.has(origin);
  };

  app.use((req, res, next) => {
    const requestHost = req.headers['x-forwarded-host'] || req.headers.host;
    cors({
      origin(origin, callback) {
        if (!origin || isOriginAllowed(origin, requestHost)) {
          callback(null, true);
        } else {
          callback(null, false);
        }
      },
      credentials: true,
    })(req, res, next);
  });

  // Same-origin CSRF check on cookie-authenticated API mutations when browser sends an Origin header
  app.use('/api', (req, res, next) => {
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      next();
      return;
    }
    if (req.headers['sec-fetch-site'] === 'same-origin') {
      next();
      return;
    }
    const origin = req.headers.origin;
    if (typeof origin === 'string' && origin) {
      const requestHost = req.headers['x-forwarded-host'] || req.headers.host;
      if (!isOriginAllowed(origin, requestHost)) {
        sendError(res, 403, 'forbidden_origin', 'Cross-origin mutation rejected.', null);
        return;
      }
    }
    next();
  });

  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  const skipRateLimit = options.disableRateLimit || process.env.NODE_ENV === 'test';
  const passThrough: express.RequestHandler = (_req, _res, next) => next();

  const makeLimiter = (max: number, message: string) =>
    skipRateLimit
      ? passThrough
      : rateLimit({
          windowMs: 15 * 60 * 1000,
          max,
          standardHeaders: true,
          legacyHeaders: false,
          handler: (_req, res) => {
            sendError(res, 429, 'rate_limited', message, null);
          },
        });

  const apiLimiter = makeLimiter(600, 'Too many requests. Please wait a moment and try again.');
  const authLimiter = makeLimiter(20, 'Too many authentication attempts. Please wait 15 minutes.');
  const suggestLimiter = makeLimiter(15, 'Too many outline suggestion requests. Please try again shortly.');

  app.use('/api', apiLimiter);

  const { requireAuth, requirePresentationOwner, requireSlideOwner } = createAuthMiddleware(db);

  // Health endpoint (public)
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, demoMode: isDemoMode() });
  });

  // Auth routes
  app.use('/api/auth', createAuthRouter(db, requireAuth, authLimiter));

  // Presentations & nested slides routes
  app.use(
    '/api/presentations',
    createPresentationsRouter(db, requireAuth, requirePresentationOwner, suggestLimiter)
  );

  // Direct slide routes
  app.use('/api/slides', createSlidesRouter(db, requireAuth, requireSlideOwner));

  // Sample data loader for the current signed-in user
  app.post('/api/sample-data', requireAuth, (req: AuthedRequest, res) => {
    const result = createSampleCopyForUser(db, req.user!.id);
    if (!result.ok) {
      sendError(res, 400, 'limit_exceeded', result.message, null);
      return;
    }
    res.status(201).json({ ok: true, createdIds: result.createdIds });
  });

  // In-app isolated self-test runner (logged-in users only; runs against temporary :memory: DB)
  app.post('/api/selftest', requireAuth, async (_req, res, next) => {
    try {
      const results = await runSelfTests();
      res.json({ results });
    } catch (err) {
      next(err);
    }
  });

  // Unmatched API route -> uniform 404 JSON
  app.all('/api/*', (_req, res) => {
    sendError(res, 404, 'not_found', 'API endpoint not found.', null);
  });

  app.use(globalErrorHandler);

  return app;
}
