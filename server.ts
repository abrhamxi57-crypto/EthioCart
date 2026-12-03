import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { createServer as createViteServer } from 'vite';
import { catalogRouter } from './src/server/routes/catalog.ts';
import { commerceRouter } from './src/server/routes/commerce.ts';
import { adminRouter } from './src/server/routes/admin.ts';
import { storageProvider } from './src/server/storage.ts';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Lightweight in-memory sliding-window rate limiter for API protection
const rateHits = new Map<string, { count: number; resetAt: number }>();

function apiRateLimiter(req: Request, res: Response, next: NextFunction) {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const entry = rateHits.get(key);
  if (!entry || entry.resetAt < now) {
    rateHits.set(key, { count: 1, resetAt: now + 60_000 });
    return next();
  }
  entry.count += 1;
  if (entry.count > 240) {
    return res.status(429).json({ error: 'Too many requests. Please slow down.' });
  }
  return next();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Scoped CORS (no wildcard origin on authenticated routes)
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        if (
          origin.includes('localhost') ||
          origin.includes('127.0.0.1') ||
          origin.endsWith('.run.app')
        ) {
          return cb(null, true);
        }
        return cb(null, false);
      },
      credentials: false,
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'ethiocart-3d-commerce' });
  });

  // Public-only confined storage file server (never serves private capture assets)
  app.get('/api/storage/*key', (req, res) => {
    const rawParam = (req.params as Record<string, string | string[]>).key;
    const storageKey = Array.isArray(rawParam) ? rawParam.join('/') : String(rawParam || '');
    const resolved = storageProvider.resolvePublicFile(storageKey);
    if (!resolved || !fs.existsSync(resolved)) {
      return res.status(404).json({ error: 'Public asset not found.' });
    }
    return res.sendFile(resolved);
  });

  // Mount decoupled API domains
  app.use('/api', apiRateLimiter, catalogRouter);
  app.use('/api', apiRateLimiter, commerceRouter);
  app.use('/api/admin', apiRateLimiter, adminRouter);

  // Unknown API routes return clean JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*splat', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Centralized error boundary
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled server error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error.' });
    }
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EthioCart 3D Commerce server listening on http://localhost:${PORT}`);
  });
}

void startServer();
