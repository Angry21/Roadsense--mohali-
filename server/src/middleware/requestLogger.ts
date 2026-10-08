import { Request, Response, NextFunction } from 'express';

/**
 * Request logger middleware.
 * Logs method, path, status, duration and requestId.
 * Does NOT log request bodies, file data, or GPS coordinates.
 */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;
    const requestId = (res.locals['requestId'] as string) ?? '-';
    console.log(
      `[${new Date().toISOString()}] ${req.method} ${req.path} ${res.statusCode} ${duration}ms [${requestId}]`
    );
  });

  next();
}
