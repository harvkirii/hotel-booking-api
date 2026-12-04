import { Router } from 'express';
import authRoutes from './auth.routes.js';
import roomRoutes from './room.routes.js';
import roomTypeRoutes from './roomType.routes.js';

const router = Router();

router.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

router.use('/auth', authRoutes);
router.use('/room-types', roomTypeRoutes);
router.use('/rooms', roomRoutes);

export default router;
