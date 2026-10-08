import { Router, Request, Response, NextFunction } from 'express';
import { getRoutingProvider } from '../services/RoutingProvider.js';
import type { RouteResponse } from '@roadsense/shared';

const router = Router();

/**
 * POST /api/route
 *
 * Implements Mohali Service-Area Validation & Source-Backed Complaint Routing.
 *
 * SECURITY INVARIANT:
 * - The server owns all routing decisions from data/mohali-authorities.json.
 * - Client-supplied authorityId, sourceId, sourceUrl, or overrides in the body
 *   are strictly ignored and never accepted.
 * - Fails closed: unroutable coordinates, missing accuracy, or ambiguous
 *   boundaries yield a structured 200 OK unrouted product response with
 *   verified fallback channels.
 */
router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const requestId =
      (res.locals['requestId'] as string) || req.headers['x-request-id']?.toString() || 'unknown';

    // Extract ONLY allowed coordinate fields. Ignore any client-supplied authority/source/overrides.
    const { latitude, longitude, accuracyMeters } = req.body ?? {};

    const provider = getRoutingProvider();
    const result = await provider.resolve(latitude, longitude, accuracyMeters);

    if (result.status === 'routed' && result.route && result.source) {
      const responseBody: RouteResponse = {
        ok: true,
        status: 'routed',
        route: result.route,
        reason: result.reason,
        source: result.source,
        limitations: result.limitations || [
          'This route does not prove exact road ownership.',
        ],
        requestId,
      };
      res.status(200).json(responseBody);
      return;
    }

    // Unrouted status
    const unroutedBody: RouteResponse = {
      ok: true,
      status: 'unrouted',
      reason: result.reason,
      fallbackChannels: result.fallbackChannels || [],
      requestId,
    };
    res.status(200).json(unroutedBody);
    return;
  } catch (err: unknown) {
    // Fail-closed even on unexpected exceptions: do not crash
    next(err);
    return;
  }
});

export { router as routeRouter };
