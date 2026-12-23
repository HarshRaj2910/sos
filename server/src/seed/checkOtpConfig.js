import dotenv from 'dotenv';
dotenv.config();

import {
  getConfiguredEmailProvider,
  sendEmailOtp,
} from '../services/otpDeliveryService.js';

/**
 * Diagnostic script to test Brevo/SMTP email OTP without exposing secrets.
 * Phone OTP is simulated on-site (no external SMS provider required).
 *
 * Usage:
 *   npm run check-otp
 *   node src/seed/checkOtpConfig.js --email=you@gmail.com
 */
async function main() {
  const emailProvider = getConfiguredEmailProvider();

  console.log('Email provider:', emailProvider || 'NOT CONFIGURED (set BREVO_API_KEY + BREVO_SENDER_EMAIL)');
  console.log('Phone OTP:      Simulated on-site (generated & shown directly by LifeLink)');

  const emailArg = process.argv.slice(2).find((a) => a.startsWith('--email='))?.split('=')[1];
  if (emailArg) {
    console.log(`Sending test email OTP to ${emailArg}...`);
    const res = await sendEmailOtp({ to: emailArg, code: '123456', purpose: 'verification' });
    console.log('Email result:', res);
  }
}

main().catch((err) => {
  console.error('OTP Check FAILED:', err.message);
  process.exit(1);
});
