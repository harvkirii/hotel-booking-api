import { Router } from 'express';
import * as authController from '../controllers/auth.controller.js';
import { authRateLimiter } from '../middleware/authRateLimiter.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { loginSchema, registerSchema } from '../validators/auth.validator.js';

const router = Router();

router.post(
  '/register',
  authRateLimiter,
  validate({ body: registerSchema }),
  authController.register,
);
router.post('/login', authRateLimiter, validate({ body: loginSchema }), authController.login);
router.get('/me', requireAuth, authController.me);

export default router;
