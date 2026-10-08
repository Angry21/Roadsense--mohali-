import { Request, Response, NextFunction } from 'express';
import { config } from '../config/index.js';

/**
 * Centralised error handler.
 * Must be registered LAST in the Express middleware chain.
 *
 * Ensures:
 * - stack traces are never returned in production;
 * - every error response includes the requestId;
 * - known HTTP status codes are preserved;
 * - a structured { ok, error, requestId } envelope is always returned.
 */

export interface AppError extends Error {
  statusCode?: number;
  errorCode?: string;
}

export function createAppError(
  message: string,
  statusCode = 500,
  errorCode = 'INTERNAL_ERROR'
): AppError {
  const err: AppError = new Error(message);
  err.statusCode = statusCode;
  err.errorCode = errorCode;
  return err;
}

export function errorHandler(
  err: AppError,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const statusCode = err.statusCode ?? 500;
  const errorCode = err.errorCode ?? (err as any).code ?? 'INTERNAL_ERROR';
  const requestId = (res.locals['requestId'] as string) ?? 'unknown';

  // Log the error server-side (full details including stack in dev)
  if (config.isDevelopment) {
    console.error(`[ERROR] ${requestId} ${errorCode}: ${err.message}`);
    if (err.stack) console.error(err.stack);
  } else {
    console.error(`[ERROR] ${requestId} ${errorCode}: ${err.message}`);
  }

  res.status(statusCode).json({
    ok: false,
    error: {
      code: errorCode,
      // Never expose internal stack trace details in production
      message: config.isProduction ? sanitiseMessage(err.message) : err.message,
    },
    requestId,
  });
}

/**
 * Remove anything that looks like a file path or stack frame in production messages.
 */
function sanitiseMessage(message: string): string {
  return message.replace(/\s+at\s+.+/g, '').trim();
}
