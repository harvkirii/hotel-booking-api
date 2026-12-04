import { Router } from 'express';
import * as roomController from '../controllers/room.controller.js';
import { adminOnly } from '../middleware/adminOnly.js';
import { validate } from '../middleware/validate.js';
import { idParamsSchema } from '../validators/common.validator.js';
import {
  createRoomSchema,
  roomListQuerySchema,
  updateRoomSchema,
} from '../validators/room.validator.js';

const router = Router();

router.get('/', validate({ query: roomListQuerySchema }), roomController.list);
router.get('/:id', validate({ params: idParamsSchema }), roomController.getOne);
router.post('/', adminOnly, validate({ body: createRoomSchema }), roomController.create);
router.patch(
  '/:id',
  adminOnly,
  validate({ params: idParamsSchema, body: updateRoomSchema }),
  roomController.update,
);
router.delete('/:id', adminOnly, validate({ params: idParamsSchema }), roomController.remove);

export default router;
