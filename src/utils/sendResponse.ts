import type { Response } from 'express';

type Meta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

type ResponseOptions<T> = {
  statusCode?: number;
  message?: string;
  data?: T;
  meta?: Meta;
};

export const sendResponse = <T>(res: Response, options: ResponseOptions<T> = {}) => {
  const { statusCode = 200, message = 'Success', data, meta } = options;
  return res.status(statusCode).json({
    success: true,
    message,
    data,
    ...(meta ? { meta } : {}),
  });
};

export default sendResponse;
