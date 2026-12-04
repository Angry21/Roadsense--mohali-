import express from 'express';
import cors from 'cors';
import helmet from 'helmet';

import { config } from './config/index.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { requestLogger } from './middleware/requestLogger.js';
import { errorHandler } from './middleware/errorHandler.js';
import { healthRouter } from './routes/health.js';
import { analyzeRouter } from './routes/analyze.js';
import { routeRouter } from './routes/route.js';
import { reportsRouter } from './routes/reports.js';
import { emailRouter, syncAndProcessReplies } from './routes/email.js';
import { connectDB, isDBConnected } from './db/connection.js';
import { getImageBuffer, getImageById } from './services/imageStorage.js';
import { createAppError } from './middleware/errorHandler.js';

const app = express();

// ──── 1. Request ID (must be first) ──────────────────────────────────────────
app.use(requestIdMiddleware);

// ──── 2. Security headers ─────────────────────────────────────────────────────
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// ──── 3. CORS ─────────────────────────────────────────────────────────────────
app.use(
  cors({
    origin: config.clientOrigin,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-Request-ID', 'X-RoadSense-Installation-Id'],
    exposedHeaders: ['X-Request-ID'],
  })
);

// ──── 4. Body / size limits ───────────────────────────────────────────────────
app.use(express.json({ limit: '1mb' }));
// multipart/file size limits will be added in Milestone 2 with multer

// ──── 5. Request logging ──────────────────────────────────────────────────────
app.use(requestLogger);

// ──── 6. Routes ───────────────────────────────────────────────────────────────
app.use('/api/health', healthRouter);
app.use('/api/analyze', analyzeRouter);
app.use('/api/route', routeRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/reports', emailRouter);
app.use('/api/email', emailRouter);

// GET /api/images/:id – Authoritative original image evidence retrieval (Phase 5)
app.get('/api/images/:id', (req, res, next) => {
  const imageId = req.params['id'];
  if (!imageId) {
    return next(createAppError('Image identifier is required.', 400, 'IMG_REQUIRED'));
  }
  const info = getImageById(imageId);
  const buffer = getImageBuffer(imageId);
  if (!info || !buffer) {
    return next(createAppError('Image evidence not found.', 404, 'NOT_FOUND'));
  }
  res.setHeader('Content-Type', info.mimeType);
  res.setHeader('Content-Length', buffer.length.toString());
  res.setHeader('ETag', `"${info.sha256}"`);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(buffer);
});

// 404 handler for unknown routes
app.use((_req, res) => {
  res.status(404).json({
    ok: false,
    error: { code: 'NOT_FOUND', message: 'The requested endpoint does not exist.' },
    requestId: res.locals['requestId'] ?? 'unknown',
  });
});

// ──── 7. Error handler (must be last) ────────────────────────────────────────
app.use(errorHandler);

export { app };

// Only start listening when this file is the entry point (not during tests)
if (require.main === module) {
  app.listen(config.port, async () => {
    console.log(`[RoadSense] Server running on http://localhost:${config.port}`);
    console.log(`[RoadSense] Environment: ${config.nodeEnv}`);
    console.log(`[RoadSense] CORS origin: ${config.clientOrigin}`);

    // Connect to MongoDB if configured
    try {
      await connectDB();
      if (
        config.nodeEnv !== 'test' &&
        config.emailProvider === 'gmail' &&
        config.gmailUser &&
        config.gmailAppPassword &&
        isDBConnected()
      ) {
        const pollIntervalMs = 20_000;
        console.log(
          `[RoadSense Email] Starting background Gmail IMAP reply poller (every ${pollIntervalMs / 1000}s)`
        );
        const initialTimer = setTimeout(() => {
          void syncAndProcessReplies().catch((err) => {
            console.warn('[RoadSense Email] Initial IMAP sync warning:', (err as Error)?.message);
          });
        }, 3_000);
        initialTimer.unref();

        const pollTimer = setInterval(() => {
          void syncAndProcessReplies().catch((err) => {
            console.warn('[RoadSense Email] Background IMAP sync warning:', (err as Error)?.message);
          });
        }, pollIntervalMs);
        pollTimer.unref();
      }
    } catch {
      console.warn('[RoadSense DB] Continuing without database connection; persistence requests will fail-closed.');
    }
  });
}
