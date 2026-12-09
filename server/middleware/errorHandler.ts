import type { NextFunction, Request, Response } from 'express';
import type { ApiErrorBody } from '../../shared/types.ts';

export class HttpError extends Error {
  status: number;
  error: string;
  field: string | null;

  constructor(status: number, error: string, message: string, field: string | null = null) {
    super(message);
    this.status = status;
    this.error = error;
    this.field = field;
  }
}

export function sendError(
  res: Response,
  status: number,
  error: string,
  message: string,
  field: string | null = null
): Response {
  const body: ApiErrorBody = { error, field, message };
  return res.status(status).json(body);
}

export function globalErrorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof HttpError) {
    sendError(res, err.status, err.error, err.message, err.field);
    return;
  }

  // Handle malformed JSON body from express.json()
  if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
    sendError(res, 400, 'invalid_json', 'Malformed JSON request body.', null);
    return;
  }

  console.error('[server error]', err);
  sendError(res, 500, 'internal_error', 'An unexpected server error occurred.', null);
}
