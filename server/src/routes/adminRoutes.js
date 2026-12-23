import { Router } from 'express';
import {
  listResponders,
  verifyResponder,
  verifyResponderSchema,
  getAdminOverview,
} from '../controllers/adminController.js';
import { protect } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

// Every admin route requires a logged-in admin
router.use(protect, requireRole('admin'));

router.get('/overview', getAdminOverview);
router.get('/responders', listResponders);
router.patch(
  '/responders/:id/verify',
  validateBody(verifyResponderSchema),
  verifyResponder
);

export default router;
