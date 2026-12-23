import mongoose from 'mongoose';
import { fromGeoPoint } from '../utils/geo.js';

export const SHELTER_TYPES = ['flood', 'cyclone', 'medical', 'general'];

const shelterSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Shelter name is required'],
      trim: true,
      maxlength: 160,
    },
    address: {
      type: String,
      required: [true, 'Shelter address is required'],
      trim: true,
      maxlength: 300,
    },
    type: {
      type: String,
      enum: SHELTER_TYPES,
      default: 'general',
    },
    capacity: {
      type: Number,
      required: true,
      min: 1,
      max: 100000,
    },
    occupancy: {
      type: Number,
      default: 0,
      min: 0,
    },
    isOpen: {
      type: Boolean,
      default: true,
      index: true,
    },
    contactPhone: {
      type: String,
      trim: true,
      maxlength: 25,
      default: '',
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        required: true,
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        required: true,
      },
    },
  },
  {
    timestamps: true,
  }
);

shelterSchema.index({ location: '2dsphere' });

shelterSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    name: this.name,
    address: this.address,
    type: this.type,
    capacity: this.capacity,
    occupancy: this.occupancy,
    availableSpots: Math.max(0, this.capacity - this.occupancy),
    isOpen: this.isOpen,
    contactPhone: this.contactPhone,
    location: fromGeoPoint(this.location),
    updatedAt: this.updatedAt,
  };
};

export const Shelter = mongoose.model('Shelter', shelterSchema);
