import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User, RESPONDER_ROLES, OTP_REQUIRED_ROLES } from '../models/User.js';
import { signToken } from '../middleware/auth.js';
import { env } from '../config/env.js';
import { BLOOD_GROUPS } from '../utils/bloodGroups.js';
import { toGeoPoint } from '../utils/geo.js';
import { safeTokenEquals } from '../utils/shortCode.js';
import { sendEmailOtp } from '../services/otpDeliveryService.js';

const PUBLIC_REGISTER_ROLES = ['citizen', ...RESPONDER_ROLES];

function hashResetCode(code) {
  return crypto.createHash('sha256').update(String(code)).digest('hex');
}

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
    email: z.string().trim().toLowerCase().email('Please provide a valid email'),
    phone: z.string().trim().max(20).optional().default(''),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(100),
    role: z.enum(PUBLIC_REGISTER_ROLES).default('citizen'),
    organizationName: z.string().trim().max(160).optional().default(''),
    bloodGroup: z.enum(BLOOD_GROUPS).optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
  })
  .superRefine((data, ctx) => {
    const isResponder = RESPONDER_ROLES.includes(data.role);

    if (isResponder && !data.phone) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['phone'],
        message: 'Phone number is required for responder and donor accounts.',
      });
    }

    if (isResponder && data.role !== 'donor' && !data.organizationName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['organizationName'],
        message: 'Station or organization name is required for responders.',
      });
    }

    if (data.role === 'donor' && !data.bloodGroup) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['bloodGroup'],
        message: 'Please select your blood group.',
      });
    }

    const hasLat = typeof data.lat === 'number';
    const hasLng = typeof data.lng === 'number';
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['lat'],
        message: 'Both latitude and longitude are required when setting location.',
      });
    }
  });

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please provide a valid email'),
  password: z.string().min(1, 'Password is required'),
});

export const adminLoginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please provide a valid email'),
  password: z.string().min(1, 'Password is required'),
  adminCode: z.string().trim().min(1, 'Admin confirmation code is required').max(64),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please provide a valid email'),
});

export const resetPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please provide a valid email'),
  resetCode: z.string().trim().length(6, 'Reset code must be 6 digits'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .max(100),
});

export const sendOtpSchema = z.object({
  channel: z.enum(['email', 'phone']),
});

export const verifyOtpSchema = z.object({
  channel: z.enum(['email', 'phone']),
  code: z.string().trim().length(6, 'OTP must be 6 digits'),
});

export const availabilitySchema = z.object({
  isAvailable: z.boolean(),
});

export const locationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120).optional(),
    email: z.string().trim().toLowerCase().email('Please provide a valid email').optional(),
    phone: z.string().trim().max(20).optional(),
    organizationName: z.string().trim().max(160).optional(),
    bloodGroup: z.enum(BLOOD_GROUPS).optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
  })
  .superRefine((data, ctx) => {
    const hasLat = typeof data.lat === 'number';
    const hasLng = typeof data.lng === 'number';
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['lat'],
        message: 'Both latitude and longitude are required when updating location.',
      });
    }
  });

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .max(100),
});

export const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Please confirm your password to delete your account'),
});

export async function register(req, res, next) {
  try {
    const {
      name,
      email,
      phone,
      password,
      role,
      organizationName,
      bloodGroup,
      lat,
      lng,
    } = req.body;

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email already exists.',
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const isCitizen = role === 'citizen';
    const needsOtp = OTP_REQUIRED_ROLES.includes(role);

    const userData = {
      name,
      email,
      phone,
      passwordHash,
      role,
      // Citizens are auto-approved; responders/donors must be approved by Admin
      isVerified: isCitizen,
      emailVerified: !needsOtp,
      phoneVerified: !needsOtp,
      verificationStatus: isCitizen ? 'approved' : 'pending',
      isSimulated: !isCitizen,
      organizationName: isCitizen ? '' : organizationName,
      isAvailable: true,
    };

    if (typeof lat === 'number' && typeof lng === 'number') {
      userData.location = toGeoPoint(lat, lng);
      userData.lastLocationUpdatedAt = new Date();
    }

    if (role === 'donor') {
      userData.donorDetails = {
        bloodGroup,
        privacyConsent: true,
      };
    }

    if (role === 'blood_bank') {
      userData.bloodStock = {
        'A+': 0,
        'A-': 0,
        'B+': 0,
        'B-': 0,
        'AB+': 0,
        'AB-': 0,
        'O+': 0,
        'O-': 0,
      };
    }

    const user = await User.create(userData);
    const token = signToken(user);

    return res.status(201).json({
      success: true,
      message: isCitizen
        ? 'Account created successfully.'
        : needsOtp
          ? 'Account created! Please verify your real Email OTP and Phone OTP before Admin approval.'
          : 'Responder account created. Waiting for Admin verification before receiving live alerts.',
      token,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    // Force Admin accounts to use the dedicated /admin/login page + confirmation code
    if (user.role === 'admin') {
      return res.status(403).json({
        success: false,
        code: 'USE_ADMIN_LOGIN',
        message:
          'Admin accounts must sign in through the dedicated Admin Login page with the Admin confirmation code.',
      });
    }

    const token = signToken(user);

    return res.json({
      success: true,
      message: 'Login successful.',
      token,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/admin/login
 * Dedicated Admin portal login: requires role === 'admin' AND valid ADMIN_CONFIRM_CODE.
 */
export async function adminLogin(req, res, next) {
  try {
    const { email, password, adminCode } = req.body;

    if (!safeTokenEquals(adminCode.trim().toUpperCase(), env.adminConfirmCode.trim().toUpperCase())) {
      return res.status(403).json({
        success: false,
        message: 'Invalid Admin confirmation code.',
      });
    }

    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid admin email or password.',
      });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid admin email or password.',
      });
    }

    if (user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Access denied. Only Admin accounts can sign in here.',
      });
    }

    const token = signToken(user);

    return res.json({
      success: true,
      message: 'Admin login successful.',
      token,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/forgot-password
 * Generates a 6-digit reset code valid for 15 minutes (SHA-256 hashed in MongoDB).
 * In non-production demo mode, returns `demoResetCode` since no SMTP server is configured.
 */
export async function forgotPassword(req, res, next) {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email });

    const genericMsg =
      'If an account exists for that email, a 6-digit reset code has been generated.';

    if (!user) {
      if (env.nodeEnv !== 'production') {
        return res.status(404).json({
          success: false,
          message: `No account found for "${email}". Check the spelling or run "npm run create-admin" / "npm run seed" in server/.`,
        });
      }
      return res.json({
        success: true,
        message: genericMsg,
      });
    }

    const resetCode = String(crypto.randomInt(100000, 1000000));
    user.resetPasswordTokenHash = hashResetCode(resetCode);
    user.resetPasswordExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await user.save();

    const delivery = await sendEmailOtp({
      to: email,
      code: resetCode,
      purpose: 'reset',
    });

    const allowDevCode =
      !delivery.configured &&
      (env.nodeEnv !== 'production' || process.env.ALLOW_DEV_OTP_FALLBACK === 'true');

    return res.json({
      success: true,
      deliveredVia: delivery.deliveredVia,
      message: delivery.configured
        ? `A 6-digit password reset code has been sent to your email via ${delivery.deliveredVia.toUpperCase()}.`
        : 'Email provider (Brevo/SMTP) is not configured yet — showing local dev code below.',
      ...(allowDevCode ? { demoResetCode: resetCode } : {}),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/reset-password
 * Verifies the 6-digit reset code and updates the password hash.
 */
export async function resetPassword(req, res, next) {
  try {
    const { email, resetCode, newPassword } = req.body;

    const user = await User.findOne({ email }).select(
      '+resetPasswordTokenHash +resetPasswordExpiresAt'
    );

    if (
      !user ||
      !user.resetPasswordTokenHash ||
      !user.resetPasswordExpiresAt ||
      user.resetPasswordExpiresAt.getTime() < Date.now()
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired reset code. Please request a new one.',
      });
    }

    const incomingHash = hashResetCode(resetCode);
    if (!safeTokenEquals(incomingHash, user.resetPasswordTokenHash)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired reset code.',
      });
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    user.resetPasswordTokenHash = null;
    user.resetPasswordExpiresAt = null;
    await user.save();

    return res.json({
      success: true,
      message: 'Password updated successfully. You can now log in.',
    });
  } catch (err) {
    next(err);
  }
}

export async function getMe(req, res) {
  return res.json({
    success: true,
    user: req.user.toSafeJSON(),
  });
}

const OTP_COOLDOWN_MS = 60 * 1000; // 60s between OTP resends
const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
const OTP_MAX_ATTEMPTS = 5;

/**
 * POST /api/auth/otp/send
 * - Email: sends real 6-digit OTP via Brevo API / SMTP.
 * - Phone: generates a simulated 6-digit OTP directly on the site (no Twilio/SMS API).
 */
export async function sendOtp(req, res, next) {
  try {
    const { channel } = req.body;
    const user = await User.findById(req.user._id).select(
      '+emailOtpHash +emailOtpExpiresAt +phoneOtpHash +phoneOtpExpiresAt'
    );

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    if (channel === 'email' && user.emailVerified) {
      return res.json({
        success: true,
        alreadyVerified: true,
        message: 'Email is already verified.',
        user: user.toSafeJSON(),
      });
    }

    if (channel === 'phone' && user.phoneVerified) {
      return res.json({
        success: true,
        alreadyVerified: true,
        message: 'Phone number is already verified.',
        user: user.toSafeJSON(),
      });
    }

    if (channel === 'phone' && !user.phone) {
      return res.status(400).json({
        success: false,
        message: 'No phone number is saved on this account.',
      });
    }

    // Apply 60s cooldown only on real email sends (no wait needed for simulated on-site phone OTP)
    if (channel === 'email') {
      const lastSent = user.otpLastSentAt?.email;
      if (lastSent && Date.now() - new Date(lastSent).getTime() < OTP_COOLDOWN_MS) {
        const waitSecs = Math.ceil(
          (OTP_COOLDOWN_MS - (Date.now() - new Date(lastSent).getTime())) / 1000
        );
        return res.status(429).json({
          success: false,
          message: `Please wait ${waitSecs}s before requesting another email OTP.`,
        });
      }
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashResetCode(code);
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MS);

    if (channel === 'phone') {
      user.phoneOtpHash = codeHash;
      user.phoneOtpExpiresAt = expiresAt;
      user.otpLastSentAt = { ...user.otpLastSentAt, phone: new Date() };
      user.otpAttempts = { ...user.otpAttempts, phone: 0 };
      await user.save();

      console.log(`[OTP PHONE - SITE DEMO] To: ${user.phone} | Code: ${code}`);

      return res.json({
        success: true,
        channel: 'phone',
        deliveredVia: 'site_demo',
        configured: false,
        cooldownSeconds: 0,
        message:
          'Simulated Phone OTP generated by LifeLink. Enter the 6-digit code shown below to verify.',
        devOtp: code,
      });
    }

    // Real Email OTP (Brevo / SMTP)
    const delivery = await sendEmailOtp({ to: user.email, code, purpose: 'verification' });
    user.emailOtpHash = codeHash;
    user.emailOtpExpiresAt = expiresAt;
    user.otpLastSentAt = { ...user.otpLastSentAt, email: new Date() };
    user.otpAttempts = { ...user.otpAttempts, email: 0 };
    await user.save();

    const allowDevOtp =
      !delivery.configured &&
      (env.nodeEnv !== 'production' || process.env.ALLOW_DEV_OTP_FALLBACK === 'true');

    const msg = delivery.configured
      ? `OTP sent to ${user.email} via ${delivery.deliveredVia.toUpperCase()}.`
      : 'Email provider not configured in server/.env yet. Add BREVO_API_KEY + BREVO_SENDER_EMAIL (or SMTP_*) for real emails (dev OTP shown below).';

    return res.json({
      success: true,
      channel: 'email',
      deliveredVia: delivery.deliveredVia,
      configured: delivery.configured,
      cooldownSeconds: 60,
      message: msg,
      ...(allowDevOtp ? { devOtp: code } : {}),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/otp/verify
 * Verifies the 6-digit OTP for email or phone with max 5 attempts.
 */
export async function verifyOtp(req, res, next) {
  try {
    const { channel, code } = req.body;
    const user = await User.findById(req.user._id).select(
      '+emailOtpHash +emailOtpExpiresAt +phoneOtpHash +phoneOtpExpiresAt'
    );

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    const hashField = channel === 'email' ? 'emailOtpHash' : 'phoneOtpHash';
    const expiryField = channel === 'email' ? 'emailOtpExpiresAt' : 'phoneOtpExpiresAt';
    const verifiedField = channel === 'email' ? 'emailVerified' : 'phoneVerified';

    if (user[verifiedField]) {
      return res.json({
        success: true,
        message: `${channel === 'email' ? 'Email' : 'Phone'} is already verified.`,
        user: user.toSafeJSON(),
      });
    }

    const storedHash = user[hashField];
    const expiresAt = user[expiryField];
    const attempts = user.otpAttempts?.[channel] || 0;

    if (!storedHash || !expiresAt || new Date(expiresAt).getTime() < Date.now()) {
      return res.status(400).json({
        success: false,
        message: 'OTP is missing or expired. Please request a new OTP.',
      });
    }

    if (attempts >= OTP_MAX_ATTEMPTS) {
      return res.status(429).json({
        success: false,
        message: 'Too many invalid attempts. Please request a fresh OTP.',
      });
    }

    const incomingHash = hashResetCode(code);
    if (!safeTokenEquals(incomingHash, storedHash)) {
      user.otpAttempts = { ...user.otpAttempts, [channel]: attempts + 1 };
      await user.save();
      const left = Math.max(0, OTP_MAX_ATTEMPTS - (attempts + 1));
      return res.status(400).json({
        success: false,
        message: `Incorrect OTP. ${left} attempt(s) remaining.`,
      });
    }

    user[verifiedField] = true;
    user[hashField] = null;
    user[expiryField] = null;
    user.otpAttempts = { ...user.otpAttempts, [channel]: 0 };
    await user.save();

    return res.json({
      success: true,
      message: `${channel === 'email' ? 'Email' : 'Phone number'} verified successfully!`,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
}

export async function updateAvailability(req, res, next) {
  try {
    req.user.isAvailable = req.body.isAvailable;
    await req.user.save();

    return res.json({
      success: true,
      message: req.user.isAvailable
        ? 'You are now ON DUTY and eligible for alerts.'
        : 'You are now OFF DUTY.',
      user: req.user.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
}

export async function updateLocation(req, res, next) {
  try {
    const { lat, lng } = req.body;
    req.user.location = toGeoPoint(lat, lng);
    req.user.lastLocationUpdatedAt = new Date();
    await req.user.save();

    return res.json({
      success: true,
      message: 'Location updated.',
      user: req.user.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/auth/me
 * Allows any logged-in user (citizen, responder, donor, admin) to edit their own profile.
 * Never permits changing role or verificationStatus directly.
 */
export async function updateProfile(req, res, next) {
  try {
    const { name, email, phone, organizationName, bloodGroup, lat, lng } = req.body;
    const user = req.user;
    const needsOtp = OTP_REQUIRED_ROLES.includes(user.role);
    const notices = [];

    if (name !== undefined) {
      user.name = name;
    }

    if (email !== undefined && email !== user.email) {
      const taken = await User.findOne({ email, _id: { $ne: user._id } });
      if (taken) {
        return res.status(409).json({
          success: false,
          message: 'That email address is already registered to another account.',
        });
      }
      user.email = email;
      if (needsOtp) {
        user.emailVerified = false;
        user.emailOtpHash = null;
        user.emailOtpExpiresAt = null;
        notices.push('Email changed — please verify the new email with OTP.');
      }
    }

    if (phone !== undefined && phone !== user.phone) {
      if (RESPONDER_ROLES.includes(user.role) && !phone.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Phone number cannot be empty for responder or donor accounts.',
        });
      }
      user.phone = phone;
      if (needsOtp) {
        user.phoneVerified = false;
        user.phoneOtpHash = null;
        user.phoneOtpExpiresAt = null;
        notices.push('Phone changed — please verify the new phone number with OTP.');
      }
    }

    if (
      organizationName !== undefined &&
      user.role !== 'citizen' &&
      user.role !== 'donor'
    ) {
      user.organizationName = organizationName;
    }

    if (bloodGroup !== undefined && user.role === 'donor') {
      user.donorDetails = {
        bloodGroup,
        lastDonatedAt: user.donorDetails?.lastDonatedAt || null,
        privacyConsent: user.donorDetails?.privacyConsent ?? true,
      };
    }

    if (typeof lat === 'number' && typeof lng === 'number') {
      user.location = toGeoPoint(lat, lng);
      user.lastLocationUpdatedAt = new Date();
    }

    await user.save();

    return res.json({
      success: true,
      message:
        notices.length > 0
          ? `Profile updated. ${notices.join(' ')}`
          : 'Account details updated successfully.',
      user: user.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/auth/change-password
 */
export async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!user) {
      return res.status(404).json({ success: false, message: 'Account not found.' });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Current password is incorrect.',
      });
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    await user.save();

    return res.json({
      success: true,
      message: 'Password changed successfully.',
    });
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/auth/me
 * Deletes the authenticated user's own account after password confirmation.
 * Protects against deleting the last remaining Admin account.
 */
export async function deleteMyAccount(req, res, next) {
  try {
    const { password } = req.body;
    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!user) {
      return res.status(404).json({ success: false, message: 'Account not found.' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Incorrect password. Account was not deleted.',
      });
    }

    if (user.role === 'admin') {
      const adminCount = await User.countDocuments({ role: 'admin' });
      if (adminCount <= 1) {
        return res.status(400).json({
          success: false,
          message: 'Cannot delete the only Admin account in the system.',
        });
      }
    }

    await User.findByIdAndDelete(user._id);

    return res.json({
      success: true,
      message: 'Your account has been permanently deleted.',
    });
  } catch (err) {
    next(err);
  }
}
