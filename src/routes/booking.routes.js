import { Router } from 'express';
import * as bookingController from '../controllers/booking.controller.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { idParamsSchema } from '../validators/common.validator.js';
import {
  bookingListQuerySchema,
  createBookingSchema,
  updateBookingSchema,
} from '../validators/booking.validator.js';

const router = Router();

router.use(requireAuth);

router.get('/', validate({ query: bookingListQuerySchema }), bookingController.list);
router.get('/:id', validate({ params: idParamsSchema }), bookingController.getOne);
router.post('/', validate({ body: createBookingSchema }), bookingController.create);
router.patch(
  '/:id',
  validate({ params: idParamsSchema, body: updateBookingSchema }),
  bookingController.update,
);
router.delete('/:id', validate({ params: idParamsSchema }), bookingController.remove);

export default router;
