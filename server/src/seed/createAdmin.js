import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { validateEnv } from '../config/env.js';
import { User } from '../models/User.js';

/**
 * Safely creates or updates the initial simulated Admin account.
 * We never allow public self-registration as admin.
 */
async function createAdmin() {
  validateEnv();

  const name = process.env.ADMIN_NAME || 'LifeLink Demo Admin';
  const email = (process.env.ADMIN_EMAIL || 'admin@lifelink.demo').toLowerCase().trim();
  const phone = process.env.ADMIN_PHONE || '+919000000000';
  const password = process.env.ADMIN_PASSWORD || '';

  if (!password || password.length < 8) {
    console.error('[ADMIN] Set ADMIN_PASSWORD (min 8 chars) in server/.env before running this script.');
    process.exit(1);
  }

  await connectDB();

  const existing = await User.findOne({ email });
  if (existing) {
    console.log(`[ADMIN] Account already exists: ${email} (role: ${existing.role})`);
  } else {
    const passwordHash = await bcrypt.hash(password, 12);
    await User.create({
      name,
      email,
      phone,
      passwordHash,
      role: 'admin',
      isVerified: true,
      verificationStatus: 'approved',
      isSimulated: true,
      organizationName: 'LifeLink Central Control (Demo)',
    });
    console.log(`[ADMIN] Created simulated admin account: ${email}`);
  }

  await mongoose.disconnect();
}

createAdmin().catch((err) => {
  console.error('[ADMIN] Failed:', err.message);
  process.exit(1);
});
