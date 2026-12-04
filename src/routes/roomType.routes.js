import { Router } from 'express';
import * as roomTypeController from '../controllers/roomType.controller.js';
import { adminOnly } from '../middleware/adminOnly.js';
import { validate } from '../middleware/validate.js';
import { idParamsSchema } from '../validators/common.validator.js';
import { createRoomTypeSchema, updateRoomTypeSchema } from '../validators/roomType.validator.js';

const router = Router();

router.get('/', roomTypeController.list);
router.get('/:id', validate({ params: idParamsSchema }), roomTypeController.getOne);
router.post('/', adminOnly, validate({ body: createRoomTypeSchema }), roomTypeController.create);
router.patch(
  '/:id',
  adminOnly,
  validate({ params: idParamsSchema, body: updateRoomTypeSchema }),
  roomTypeController.update,
);
router.delete('/:id', adminOnly, validate({ params: idParamsSchema }), roomTypeController.remove);

export default router;
