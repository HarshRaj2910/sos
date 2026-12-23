import rateLimit from 'express-rate-limit';

/**
 * Limits SOS creation per IP to prevent abuse/flooding while still allowing
 * legitimate offline retries and college demo testing.
 */
export const sosCreateLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many SOS requests from this network. Please wait a moment or call 112 directly.',
  },
});

export const sosUpdateLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many updates. Please wait a moment.',
  },
});
