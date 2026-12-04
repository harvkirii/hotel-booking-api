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
    case 'P2034':
      return AppError.conflict('Concurrent request conflict, please try again');
    default:
      return null;
  }
}

function toAppError(error) {
  if (error instanceof AppError) {
    return error;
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

function logInternalError(error, req) {
  const isPrismaError = error.name?.startsWith('PrismaClient');
  const details = isPrismaError ? `${error.name} ${error.code ?? error.errorCode ?? ''}` : error;

  console.error(`${req.method} ${req.originalUrl}`, details);
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  const appError = toAppError(error);

  if (appError.statusCode === 500) {
    logInternalError(error, req);
  }

  res.status(appError.statusCode).json({
    error: {
      code: appError.code,
      message: appError.message,
      details: appError.details,
    },
  });
}
