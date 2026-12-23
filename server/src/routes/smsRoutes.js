import { Router } from 'express';
import {
  inboundSmsSchema,
  listSmsLogs,
  receiveInboundSms,
} from '../controllers/smsController.js';
import { validateBody } from '../middleware/validate.js';
import { protect } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { sosCreateLimiter } from '../middleware/rateLimit.js';

const router = Router();

// Inbound simulated SMS gateway endpoint (rate-limited, idempotent via clientEventId)
router.post(
  '/inbound',
  sosCreateLimiter,
  validateBody(inboundSmsSchema),
  receiveInboundSms
);

// Admin inbox view of received simulated SMS fallback messages
router.get('/logs', protect, requireRole('admin'), listSmsLogs);

export default router;
