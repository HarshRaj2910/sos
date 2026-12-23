import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import authRoutes from './routes/authRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import sosRoutes from './routes/sosRoutes.js';
import dispatchRoutes from './routes/dispatchRoutes.js';
import bloodRoutes from './routes/bloodRoutes.js';
import smsRoutes from './routes/smsRoutes.js';
import shelterRoutes from './routes/shelterRoutes.js';
import checkInRoutes from './routes/checkInRoutes.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';

const app = express();

// Basic security headers
app.use(helmet());

// Allow frontend origin
app.use(
  cors({
    origin: env.clientOrigin,
    credentials: true,
  })
);

// Parse JSON payloads with a safe size cap
app.use(express.json({ limit: '1mb' }));

// Gentle global limiter for auth endpoints to slow brute-force attempts
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests. Please wait a few minutes and try again.',
  },
});

app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    service: 'LifeLink API (Simulated Demo)',
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/sos', sosRoutes);
app.use('/api/dispatches', dispatchRoutes);
app.use('/api/blood', bloodRoutes);
app.use('/api/sms-gateway', smsRoutes);
app.use('/api/shelters', shelterRoutes);
app.use('/api/checkins', checkInRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
