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
import { connectDB } from './db/connection.js';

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
    } catch {
      console.warn('[RoadSense DB] Continuing without database connection; persistence requests will fail-closed.');
    }
  });
}
