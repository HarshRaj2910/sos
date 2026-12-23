import crypto from 'crypto';

/**
 * Generates a short human-readable code like LL-4821 for easy phone/radio reference.
 */
export function generateShortCode() {
  const num = crypto.randomInt(1000, 9999);
  return `LL-${num}`;
}

/**
 * Generates a cryptographically strong token so guest citizens can read/update
 * ONLY the SOS alert they created, without forcing login during an emergency.
 */
export function generateGuestToken() {
  return crypto.randomBytes(24).toString('hex');
}

/**
 * Constant-time string comparison to prevent timing leaks on guest tokens.
 */
export function safeTokenEquals(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}
