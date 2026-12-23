import mongoose from 'mongoose';
import { z } from 'zod';
import { SafeCheckIn } from '../models/SafeCheckIn.js';
import { toGeoPoint } from '../utils/geo.js';

export const createCheckInSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(120),
  phone: z.string().trim().max(20).optional().default(''),
  message: z.string().trim().max(400).optional().default('I am safe.'),
  shelterId: z.string().optional().default(''),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

/**
 * POST /api/checkins
 * Public (rate-limited) "I am safe" check-in for citizens and guests.
 */
export async function createCheckIn(req, res, next) {
  try {
    const { name, phone, message, shelterId, lat, lng } = req.body;

    const payload = {
      userId: req.user ? req.user._id : null,
      name,
      phone,
      message: message || 'I am safe.',
      shelterId: shelterId && mongoose.isValidObjectId(shelterId) ? shelterId : null,
    };

    if (typeof lat === 'number' && typeof lng === 'number') {
      payload.location = toGeoPoint(lat, lng);
    }

    const checkIn = await SafeCheckIn.create(payload);
    await checkIn.populate('shelterId', 'name');

    return res.status(201).json({
      success: true,
      message: 'Your "I Am Safe" check-in has been recorded.',
      checkIn: checkIn.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/checkins
 * Restricted to Admin, Police, and Rescue Team to protect citizen contact privacy.
 */
export async function listCheckIns(_req, res, next) {
  try {
    const checkIns = await SafeCheckIn.find()
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('shelterId', 'name');

    return res.json({
      success: true,
      checkIns: checkIns.map((c) => c.toSafeJSON()),
    });
  } catch (err) {
    next(err);
  }
}
