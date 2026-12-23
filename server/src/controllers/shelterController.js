import mongoose from 'mongoose';
import { z } from 'zod';
import { Shelter, SHELTER_TYPES } from '../models/Shelter.js';
import { toGeoPoint } from '../utils/geo.js';

export const createShelterSchema = z.object({
  name: z.string().trim().min(2).max(160),
  address: z.string().trim().min(3).max(300),
  type: z.enum(SHELTER_TYPES).default('general'),
  capacity: z.number().int().min(1).max(100000),
  occupancy: z.number().int().min(0).max(100000).default(0),
  isOpen: z.boolean().default(true),
  contactPhone: z.string().trim().max(25).optional().default(''),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const updateShelterSchema = z.object({
  occupancy: z.number().int().min(0).max(100000).optional(),
  capacity: z.number().int().min(1).max(100000).optional(),
  isOpen: z.boolean().optional(),
});

/**
 * GET /api/shelters?lat=&lng=&type=&openOnly=true
 */
export async function listShelters(req, res, next) {
  try {
    const filter = {};
    if (req.query.type && SHELTER_TYPES.includes(req.query.type)) {
      filter.type = req.query.type;
    }
    if (req.query.openOnly === 'true') {
      filter.isOpen = true;
    }

    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);

    let shelters;
    if (req.query.lat !== undefined && req.query.lng !== undefined && Number.isFinite(lat) && Number.isFinite(lng)) {
      shelters = await Shelter.find({
        ...filter,
        location: {
          $near: {
            $geometry: toGeoPoint(lat, lng),
          },
        },
      }).limit(50);
    } else {
      shelters = await Shelter.find(filter).sort({ createdAt: -1 }).limit(50);
    }

    return res.json({
      success: true,
      shelters: shelters.map((s) => s.toSafeJSON()),
    });
  } catch (err) {
    next(err);
  }
}

export async function createShelter(req, res, next) {
  try {
    const { name, address, type, capacity, occupancy, isOpen, contactPhone, lat, lng } =
      req.body;

    const shelter = await Shelter.create({
      name,
      address,
      type,
      capacity,
      occupancy: Math.min(occupancy, capacity),
      isOpen,
      contactPhone,
      location: toGeoPoint(lat, lng),
    });

    return res.status(201).json({
      success: true,
      message: 'Shelter added.',
      shelter: shelter.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
}

export async function updateShelter(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid shelter ID.' });
    }

    const shelter = await Shelter.findById(req.params.id);
    if (!shelter) {
      return res.status(404).json({ success: false, message: 'Shelter not found.' });
    }

    if (req.body.capacity !== undefined) shelter.capacity = req.body.capacity;
    if (req.body.occupancy !== undefined) {
      shelter.occupancy = Math.min(req.body.occupancy, shelter.capacity);
    }
    if (req.body.isOpen !== undefined) shelter.isOpen = req.body.isOpen;

    await shelter.save();
    return res.json({
      success: true,
      message: 'Shelter updated.',
      shelter: shelter.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteShelter(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid shelter ID.' });
    }
    const removed = await Shelter.findByIdAndDelete(req.params.id);
    if (!removed) {
      return res.status(404).json({ success: false, message: 'Shelter not found.' });
    }
    return res.json({ success: true, message: 'Shelter deleted.' });
  } catch (err) {
    next(err);
  }
}
