import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyFirebaseIdToken, type VerifiedFirebaseUser } from './server/auth/verifyFirebaseToken.ts';
import {
  createIntegrationRouter,
  handleOAuthCallback,
} from './server/integrations/integrationRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface AuthedRequest extends Request {
  user?: VerifiedFirebaseUser;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in to LifeOS.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing authentication token.' });
    return;
  }
  try {
    req.user = await verifyFirebaseIdToken(token);
    next();
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid token';
    res.status(401).json({ error: `Session verification failed: ${msg}` });
  }
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '6mb' }));
  app.use(cookieParser());

  // Shared OAuth 2.0 callback for GitHub, Slack, and Discord (with & without trailing slash)
  app.get(['/auth/callback', '/auth/callback/'], (req, res) => {
    void handleOAuthCallback(req, res);
  });

  app.use('/api', (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.use('/api/integrations', createIntegrationRouter(requireAuth));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'LifeOS',
      version: '3.1.0',
      mode: 'rule-based',
      externalAiEnabled: false,
    });
  });

  // Guarantee unmatched /api/* routes always return JSON instead of SPA HTML
  app.all(['/api', '/api/*'], (req, res) => {
    res.status(404).json({
      error: `API endpoint not found: ${req.method} ${req.originalUrl}`,
      errorCode: 'NOT_FOUND',
    });
  });

  // Guarantee Express body-parser and unexpected /api/* errors always return JSON
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (req.path.startsWith('/api')) {
      const status =
        err && typeof err === 'object' && 'status' in err && typeof (err as { status?: unknown }).status === 'number'
          ? (err as { status: number }).status
          : err && typeof err === 'object' && 'statusCode' in err && typeof (err as { statusCode?: unknown }).statusCode === 'number'
          ? (err as { statusCode: number }).statusCode
          : 500;
      const isBadJson = err instanceof SyntaxError && status === 400;
      const message = isBadJson
        ? 'Invalid JSON request body.'
        : status === 413
        ? 'Request payload is too large.'
        : err instanceof Error && err.message
        ? err.message
        : 'Unexpected server error.';
      res.status(status).json({
        error: message,
        errorCode: isBadJson ? 'INVALID_JSON_BODY' : status === 413 ? 'PAYLOAD_TOO_LARGE' : 'SERVER_ERROR',
      });
      return;
    }
    next(err);
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api')) {
        res.status(404).json({ error: `API endpoint not found: ${req.originalUrl}`, errorCode: 'NOT_FOUND' });
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(
      `LifeOS server listening on http://localhost:${port} | mode=rule-based | externalAiEnabled=false`
    );
  });
}

createServer().catch((err) => {
  console.error('Failed to start LifeOS server:', err);
  process.exit(1);
});
