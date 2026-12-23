import { Router } from 'express';
import {
  createCheckIn,
  createCheckInSchema,
  listCheckIns,
} from '../controllers/checkInController.js';
import { optionalAuth, protect } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { validateBody } from '../middleware/validate.js';
import { sosCreateLimiter } from '../middleware/rateLimit.js';

const router = Router();

router.post(
  '/',
  sosCreateLimiter,
  optionalAuth,
  validateBody(createCheckInSchema),
  createCheckIn
);

router.get(
  '/',
  protect,
  requireRole('admin', 'police', 'rescue_team'),
  listCheckIns
);

export default router;
