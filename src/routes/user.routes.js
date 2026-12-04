import { Router } from 'express';
import * as userController from '../controllers/user.controller.js';
import { adminOnly } from '../middleware/adminOnly.js';
import { validate } from '../middleware/validate.js';
import { idParamsSchema, paginationQuerySchema } from '../validators/common.validator.js';
import { updateUserRoleSchema } from '../validators/user.validator.js';

const router = Router();

router.use(adminOnly);

router.get('/', validate({ query: paginationQuerySchema }), userController.list);
router.patch(
  '/:id/role',
  validate({ params: idParamsSchema, body: updateUserRoleSchema }),
  userController.updateRole,
);

export default router;
