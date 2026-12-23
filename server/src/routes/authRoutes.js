import { Router } from 'express';
import {
  register,
  login,
  adminLogin,
  forgotPassword,
  resetPassword,
  sendOtp,
  verifyOtp,
  getMe,
  updateProfile,
  changePassword,
  deleteMyAccount,
  updateAvailability,
  updateLocation,
  registerSchema,
  loginSchema,
  adminLoginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  sendOtpSchema,
  verifyOtpSchema,
  updateProfileSchema,
  changePasswordSchema,
  deleteAccountSchema,
  availabilitySchema,
  locationSchema,
} from '../controllers/authController.js';
import { protect } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { requireRole } from '../middleware/rbac.js';
import { RESPONDER_ROLES } from '../models/User.js';

const router = Router();

router.post('/register', validateBody(registerSchema), register);
router.post('/login', validateBody(loginSchema), login);
router.post('/admin/login', validateBody(adminLoginSchema), adminLogin);
router.post('/forgot-password', validateBody(forgotPasswordSchema), forgotPassword);
router.post('/reset-password', validateBody(resetPasswordSchema), resetPassword);
router.post('/otp/send', protect, validateBody(sendOtpSchema), sendOtp);
router.post('/otp/verify', protect, validateBody(verifyOtpSchema), verifyOtp);
router.get('/me', protect, getMe);
router.patch('/me', protect, validateBody(updateProfileSchema), updateProfile);
router.patch(
  '/change-password',
  protect,
  validateBody(changePasswordSchema),
  changePassword
);
router.delete('/me', protect, validateBody(deleteAccountSchema), deleteMyAccount);

router.patch(
  '/availability',
  protect,
  requireRole(...RESPONDER_ROLES),
  validateBody(availabilitySchema),
  updateAvailability
);

router.patch(
  '/location',
  protect,
  requireRole(...RESPONDER_ROLES),
  validateBody(locationSchema),
  updateLocation
);

export default router;
