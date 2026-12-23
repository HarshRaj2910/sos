import { Router } from 'express';
import {
  getNearbyBloodBanks,
  updateBloodStock,
  updateBloodStockSchema,
} from '../controllers/bloodController.js';
import { protect } from '../middleware/auth.js';
import { requireRole, requireVerifiedResponder } from '../middleware/rbac.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

router.get('/nearby', getNearbyBloodBanks);

router.patch(
  '/stock',
  protect,
  requireVerifiedResponder,
  requireRole('blood_bank'),
  validateBody(updateBloodStockSchema),
  updateBloodStock
);

export default router;
