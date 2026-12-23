import { Router } from 'express';
import {
  getMyQueue,
  acceptDispatch,
  declineDispatch,
  updateDispatchStatus,
  updateDispatchStatusSchema,
} from '../controllers/dispatchController.js';
import { protect } from '../middleware/auth.js';
import { requireVerifiedResponder } from '../middleware/rbac.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

router.use(protect, requireVerifiedResponder);

router.get('/my-queue', getMyQueue);
router.post('/:id/accept', acceptDispatch);
router.post('/:id/decline', declineDispatch);
router.patch(
  '/:id/status',
  validateBody(updateDispatchStatusSchema),
  updateDispatchStatus
);

export default router;
