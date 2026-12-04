import { z } from 'zod';

const MAX_INT = 2_147_483_647;

function integerFromString(min, max, message) {
  return z
    .string()
    .regex(/^\d+$/, message)
    .transform(Number)
    .pipe(z.number().min(min, message).max(max, message));
}

export const idSchema = integerFromString(1, MAX_INT, 'Must be a positive integer');

export const bodyIdSchema = z.number().int().min(1).max(MAX_INT);

export const idParamsSchema = z.object({ id: idSchema });

export const paginationQuerySchema = z.object({
  page: integerFromString(1, MAX_INT, 'Must be an integer greater than or equal to 1').default(1),
  limit: integerFromString(1, 50, 'Must be an integer between 1 and 50').default(10),
});

export const dateSchema = z.iso
  .date({ error: 'Must be a valid date in YYYY-MM-DD format' })
  .transform((value) => new Date(value));

export function toPatchSchema(schema) {
  return schema
    .partial()
    .refine((data) => Object.keys(data).length > 0, 'At least one field must be provided');
}
