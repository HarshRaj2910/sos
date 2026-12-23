import { Router } from 'express';
import {
  createShelter,
  createShelterSchema,
  deleteShelter,
  listShelters,
  updateShelter,
  updateShelterSchema,
} from '../controllers/shelterController.js';
import { protect } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

router.get('/', listShelters);

router.post(
  '/',
  protect,
  requireRole('admin'),
  validateBody(createShelterSchema),
  createShelter
);

router.patch(
  '/:id',
  protect,
  requireRole('admin'),
  validateBody(updateShelterSchema),
  updateShelter
);

router.delete('/:id', protect, requireRole('admin'), deleteShelter);

export default router;
