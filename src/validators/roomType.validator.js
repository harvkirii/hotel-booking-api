import { z } from 'zod';
import { toPatchSchema } from './common.validator.js';

export const createRoomTypeSchema = z.object({
  name: z.string().trim().min(2).max(50),
  description: z.string().trim().min(1).max(500).nullable().optional(),
});

export const updateRoomTypeSchema = toPatchSchema(createRoomTypeSchema);
