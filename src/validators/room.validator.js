import { z } from 'zod';
import {
  bodyIdSchema,
  dateSchema,
  idSchema,
  paginationQuerySchema,
  toPatchSchema,
} from './common.validator.js';

const priceQuerySchema = z
  .string()
  .regex(/^\d+(\.\d{1,2})?$/, 'Must be a non-negative number with up to 2 decimal places')
  .transform(Number);

export const createRoomSchema = z.object({
  number: z.string().trim().min(1).max(10),
  floor: z.number().int().min(0).max(100),
  capacity: z.number().int().min(1).max(10),
  pricePerNight: z.number().positive().max(99_999_999.99).multipleOf(0.01),
  isActive: z.boolean().optional(),
  roomTypeId: bodyIdSchema,
});

export const updateRoomSchema = toPatchSchema(createRoomSchema);

export const roomListQuerySchema = paginationQuerySchema
  .extend({
    roomTypeId: idSchema.optional(),
    capacity: idSchema.optional(),
    minPrice: priceQuerySchema.optional(),
    maxPrice: priceQuerySchema.optional(),
    checkIn: dateSchema.optional(),
    checkOut: dateSchema.optional(),
  })
  .refine((query) => (query.checkIn === undefined) === (query.checkOut === undefined), {
    message: 'checkIn and checkOut must be provided together',
    path: ['checkIn'],
  })
  .refine(
    (query) =>
      query.checkIn === undefined || query.checkOut === undefined || query.checkOut > query.checkIn,
    { message: 'checkOut must be later than checkIn', path: ['checkOut'] },
  )
  .refine(
    (query) =>
      query.minPrice === undefined ||
      query.maxPrice === undefined ||
      query.minPrice <= query.maxPrice,
    { message: 'minPrice must not exceed maxPrice', path: ['minPrice'] },
  );
