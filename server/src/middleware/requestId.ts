import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';

/**
 * Request-ID middleware.
 * Reads X-Request-ID header from client or generates a new UUID v4.
 * Attaches the request ID to res.locals and echoes it back in the response header.
 * Every subsequent middleware and error handler can access requestId via res.locals.requestId.
 */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.headers['x-request-id'];
  const requestId =
    typeof incoming === 'string' && incoming.length > 0 ? incoming : uuidv4();

  res.locals['requestId'] = requestId;
  res.setHeader('X-Request-ID', requestId);

  next();
}
