import { ZodError } from 'zod';
import { Prisma } from '../generated/prisma/client.ts';
import { AppError } from '../utils/AppError.js';

function fromPrismaError(error) {
  switch (error.code) {
    case 'P2002':
      return AppError.conflict('Resource already exists');
    case 'P2003':
      return AppError.conflict('Operation conflicts with related data');
    case 'P2025':
      return AppError.notFound('Resource not found');
    default:
      return null;
  }
}

function toAppError(error) {
  if (error instanceof AppError) {
    return error;
  }

  if (error instanceof ZodError) {
    return AppError.validation(
      error.issues.map(({ path, message }) => ({ path: path.join('.'), message })),
    );
  }

  if (error.type === 'entity.parse.failed') {
    return AppError.badRequest('Invalid JSON in request body');
  }

  if (error.type === 'entity.too.large') {
    return AppError.badRequest('Request body is too large');
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    const appError = fromPrismaError(error);
    if (appError) {
      return appError;
    }
  }

  return AppError.internal();
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  const appError = toAppError(error);

  if (appError.statusCode === 500) {
    console.error(error);
  }

  res.status(appError.statusCode).json({
    error: {
      code: appError.code,
      message: appError.message,
      details: appError.details,
    },
  });
}
