import { Router } from 'express';
import {
  createSOS,
  getAlertById,
  updateAlertDetails,
  uploadVoiceNote,
  getVoiceNote,
  getMyAlerts,
  createSOSSchema,
  updateDetailsSchema,
} from '../controllers/sosController.js';
import { optionalAuth, protect } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { sosCreateLimiter, sosUpdateLimiter } from '../middleware/rateLimit.js';
import { voiceNoteUpload } from '../middleware/upload.js';

const router = Router();

// Logged-in citizen history (must be declared before /:id)
router.get('/mine', protect, getMyAlerts);

// Guest or logged-in SOS creation (rate-limited + idempotent via clientEventId)
router.post(
  '/',
  sosCreateLimiter,
  optionalAuth,
  validateBody(createSOSSchema),
  createSOS
);

// Owner (JWT or x-guest-token), assigned responder, or admin
router.get('/:id', optionalAuth, getAlertById);

// Post-SOS optional details update
router.patch(
  '/:id/details',
  sosUpdateLimiter,
  optionalAuth,
  validateBody(updateDetailsSchema),
  updateAlertDetails
);

// Voice note upload & protected streaming
router.post(
  '/:id/voice-note',
  sosUpdateLimiter,
  optionalAuth,
  voiceNoteUpload.single('voiceNote'),
  uploadVoiceNote
);

router.get('/:id/voice-note', optionalAuth, getVoiceNote);

export default router;
