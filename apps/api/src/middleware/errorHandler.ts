import { Request, Response, NextFunction } from 'express';
import { ErrorCodes, ApiErrorResponse } from '@feedbacklab/shared';

export function errorHandler(
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  console.error('[API Error]', err);

  const statusCode = err.statusCode || 500;
  const errorCode = err.code || ErrorCodes.INTERNAL_ERROR;
  const message = err.message || 'An unexpected internal error occurred';

  const response: ApiErrorResponse = {
    success: false,
    error: {
      code: errorCode,
      message,
      ...(err.details ? { details: err.details } : {}),
    },
  };

  res.status(statusCode).json(response);
}
