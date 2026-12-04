import { requireAuth } from './requireAuth.js';
import { requireRole } from './requireRole.js';

export const adminOnly = [requireAuth, requireRole('ADMIN')];
