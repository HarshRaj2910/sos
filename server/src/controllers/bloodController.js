import { z } from 'zod';
import { User } from '../models/User.js';
import { BLOOD_GROUPS } from '../utils/bloodGroups.js';
import { fromGeoPoint, toGeoPoint } from '../utils/geo.js';

export const updateBloodStockSchema = z.object({
  stock: z.object({
    'A+': z.number().int().min(0).max(10000),
    'A-': z.number().int().min(0).max(10000),
    'B+': z.number().int().min(0).max(10000),
    'B-': z.number().int().min(0).max(10000),
    'AB+': z.number().int().min(0).max(10000),
    'AB-': z.number().int().min(0).max(10000),
    'O+': z.number().int().min(0).max(10000),
    'O-': z.number().int().min(0).max(10000),
  }),
});

/**
 * PATCH /api/blood/stock
 * Allows a verified blood_bank account to update its available blood units.
 */
export async function updateBloodStock(req, res, next) {
  try {
    req.user.bloodStock = req.body.stock;
    await req.user.save();

    return res.json({
      success: true,
      message: 'Blood stock updated successfully.',
      user: req.user.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/blood/nearby?lat=&lng=&bloodGroup=
 * Public lookup for blood banks only — NEVER exposes individual donor details.
 */
export async function getNearbyBloodBanks(req, res, next) {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const bloodGroup = req.query.bloodGroup;

    const filter = {
      role: 'blood_bank',
      isVerified: true,
      verificationStatus: 'approved',
    };

    if (bloodGroup && BLOOD_GROUPS.includes(bloodGroup)) {
      filter[`bloodStock.${bloodGroup}`] = { $gt: 0 };
    }

    let banks;
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      banks = await User.find({
        ...filter,
        location: {
          $near: {
            $geometry: toGeoPoint(lat, lng),
            $maxDistance: 50000, // 50 km
          },
        },
      })
        .select('organizationName name phone location bloodStock isAvailable')
        .limit(20);
    } else {
      banks = await User.find(filter)
        .select('organizationName name phone location bloodStock isAvailable')
        .limit(20);
    }

    return res.json({
      success: true,
      bloodBanks: banks.map((b) => ({
        id: b._id.toString(),
        name: b.organizationName || b.name,
        phone: b.phone,
        isAvailable: b.isAvailable,
        location: fromGeoPoint(b.location),
        bloodStock: b.bloodStock || {},
      })),
    });
  } catch (err) {
    next(err);
  }
}
