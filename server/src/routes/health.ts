import { Router, Request, Response } from 'express';
import type { HealthResponse } from '@roadsense/shared';

const router = Router();

/**
 * GET /api/health
 *
 * Health check endpoint.
 * Response per deployment runbook:
 * { ok: true, service: "roadsense-api", version: "1.0.0" }
 *
 * Does NOT include secrets, DB connection state, or AI key info.
 */
router.get('/', (_req: Request, res: Response) => {
  const response: HealthResponse = {
    ok: true,
    service: 'roadsense-api',
    version: '1.0.0',
    environment: process.env['NODE_ENV'] ?? 'development',
  };
  res.status(200).json(response);
});

export { router as healthRouter };
