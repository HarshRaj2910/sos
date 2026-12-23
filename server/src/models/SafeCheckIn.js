import mongoose from 'mongoose';
import { fromGeoPoint } from '../utils/geo.js';

const safeCheckInSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: 120,
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 20,
      default: '',
    },
    message: {
      type: String,
      trim: true,
      maxlength: 400,
      default: 'I am safe.',
    },
    shelterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Shelter',
      default: null,
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
      },
      coordinates: {
        type: [Number],
      },
    },
  },
  {
    timestamps: true,
  }
);

safeCheckInSchema.index({ location: '2dsphere' }, { sparse: true });
safeCheckInSchema.index({ createdAt: -1 });

safeCheckInSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    name: this.name,
    phone: this.phone,
    message: this.message,
    shelter:
      this.shelterId && typeof this.shelterId === 'object'
        ? { id: this.shelterId._id.toString(), name: this.shelterId.name }
        : null,
    location: this.location?.coordinates?.length === 2 ? fromGeoPoint(this.location) : null,
    createdAt: this.createdAt,
  };
};

export const SafeCheckIn = mongoose.model('SafeCheckIn', safeCheckInSchema);
