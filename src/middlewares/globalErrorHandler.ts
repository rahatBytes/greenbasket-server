import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import multer from 'multer';
import ApiError from '../utils/ApiError';

type MongoErrorLike = {
  code?: number;
  keyValue?: Record<string, unknown>;
  name?: string;
  errors?: Record<string, { message?: string }>;
};

export const globalErrorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) => {
  let statusCode = 500;
  let message = 'Internal server error';
  let code = 'INTERNAL_ERROR';
  let details: unknown;

  if (err instanceof ApiError) {
    statusCode = err.statusCode;
    message = err.message;
    code = err.code;
    details = err.details;
  } else if (err instanceof ZodError) {
    statusCode = 400;
    message = 'Validation failed';
    code = 'VALIDATION_ERROR';
    details = err.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
  } else if (err instanceof multer.MulterError) {
    statusCode = 400;
    code = 'UPLOAD_ERROR';
    message = err.code === 'LIMIT_FILE_SIZE' ? 'Image is larger than 5MB' : err.message;
  } else if (err instanceof mongoose.Error.CastError) {
    statusCode = 400;
    code = 'INVALID_ID';
    message = 'Invalid identifier';
  } else if (err instanceof mongoose.Error.ValidationError) {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    message = 'Schema validation failed';
    details = Object.values(err.errors).map((item) => item.message);
  } else if (typeof err === 'object' && err !== null && (err as MongoErrorLike).code === 11000) {
    const keyValue = (err as MongoErrorLike).keyValue ?? {};
    statusCode = 409;
    code = 'DUPLICATE_KEY';
    message = 'Duplicate value';
    details = Object.keys(keyValue);
  } else if (typeof err === 'object' && err !== null && (err as Error).name === 'JsonWebTokenError') {
    statusCode = 401;
    code = 'UNAUTHENTICATED';
    message = 'Invalid token';
  } else if (err instanceof SyntaxError && 'body' in err) {
    statusCode = 400;
    code = 'INVALID_JSON';
    message = 'Invalid JSON body';
  } else if (err instanceof Error) {
    message = process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message;
  }

  if (!res.headersSent) {
    res.status(statusCode).json({
      success: false,
      message,
      error: {
        code,
        ...(details !== undefined ? { details } : {}),
      },
    });
  }
};

export default globalErrorHandler;
