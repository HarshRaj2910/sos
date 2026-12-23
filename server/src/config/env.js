import dotenv from 'dotenv';

dotenv.config();

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  adminConfirmCode: process.env.ADMIN_CONFIRM_CODE || 'INDIA1947',
};

export function validateEnv() {
  const missing = [];
  if (!env.mongoUri) missing.push('MONGODB_URI');
  if (!env.jwtSecret || env.jwtSecret.length < 16) {
    missing.push('JWT_SECRET (at least 16 characters)');
  }

  if (missing.length > 0) {
    console.error(
      `[ENV ERROR] Missing or invalid environment variables: ${missing.join(', ')}\n` +
        'Copy server/.env.example to server/.env and fill in the values.'
    );
    process.exit(1);
  }
}
