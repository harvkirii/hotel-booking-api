import { z } from 'zod';
import {
  bodyIdSchema,
  dateSchema,
  idSchema,
  paginationQuerySchema,
  toPatchSchema,
} from './common.validator.js';

const bookingStatusSchema = z.enum(['PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED']);
const guestsCountSchema = z.number().int().min(1).max(10);

export const createBookingSchema = z.object({
  roomId: bodyIdSchema,
  checkIn: dateSchema,
  checkOut: dateSchema,
  guestsCount: guestsCountSchema,
});

export const updateBookingSchema = toPatchSchema(
  z.object({
    checkIn: dateSchema,
    checkOut: dateSchema,
    guestsCount: guestsCountSchema,
    status: bookingStatusSchema,
  }),
);

export const bookingListQuerySchema = paginationQuerySchema
  .extend({
    status: bookingStatusSchema.optional(),
    roomId: idSchema.optional(),
    dateFrom: dateSchema.optional(),
    dateTo: dateSchema.optional(),
  })
  .refine(
    (query) =>
      query.dateFrom === undefined || query.dateTo === undefined || query.dateFrom <= query.dateTo,
    { message: 'dateFrom must not be later than dateTo', path: ['dateFrom'] },
  );
