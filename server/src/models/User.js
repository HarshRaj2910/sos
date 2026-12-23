import mongoose from 'mongoose';
import { BLOOD_GROUPS } from '../utils/bloodGroups.js';
import { fromGeoPoint } from '../utils/geo.js';

export const USER_ROLES = [
  'citizen',
  'police',
  'fire_station',
  'ambulance',
  'hospital',
  'blood_bank',
  'donor',
  'rescue_team',
  'admin',
];

export const RESPONDER_ROLES = [
  'police',
  'fire_station',
  'ambulance',
  'hospital',
  'blood_bank',
  'donor',
  'rescue_team',
];

// Emergency organization roles that MUST verify BOTH real Email OTP and Phone OTP
// before Admin approval is allowed.
export const OTP_REQUIRED_ROLES = [
  'police',
  'fire_station',
  'ambulance',
  'hospital',
  'blood_bank',
  'rescue_team',
];

const geoPointSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['Point'],
      required: true,
    },
    coordinates: {
      type: [Number], // [longitude, latitude]
      required: true,
      validate: {
        validator: (coords) =>
          Array.isArray(coords) &&
          coords.length === 2 &&
          coords[0] >= -180 &&
          coords[0] <= 180 &&
          coords[1] >= -90 &&
          coords[1] <= 90,
        message: 'Coordinates must be [longitude, latitude] within valid ranges.',
      },
    },
  },
  { _id: false }
);

const donorDetailsSchema = new mongoose.Schema(
  {
    bloodGroup: {
      type: String,
      enum: BLOOD_GROUPS,
      required: true,
    },
    lastDonatedAt: {
      type: Date,
      default: null,
    },
    privacyConsent: {
      type: Boolean,
      default: true,
    },
  },
  { _id: false }
);

const bloodStockSchema = new mongoose.Schema(
  {
    'A+': { type: Number, default: 0, min: 0 },
    'A-': { type: Number, default: 0, min: 0 },
    'B+': { type: Number, default: 0, min: 0 },
    'B-': { type: Number, default: 0, min: 0 },
    'AB+': { type: Number, default: 0, min: 0 },
    'AB-': { type: Number, default: 0, min: 0 },
    'O+': { type: Number, default: 0, min: 0 },
    'O-': { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: 120,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 160,
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 20,
      default: '',
    },
    passwordHash: {
      type: String,
      required: true,
      select: false, // Never returned in queries unless explicitly selected
    },
    resetPasswordTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    resetPasswordExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
    // Real Email & Phone OTP verification state (mandatory for OTP_REQUIRED_ROLES)
    emailVerified: {
      type: Boolean,
      default: false,
    },
    phoneVerified: {
      type: Boolean,
      default: false,
    },
    emailOtpHash: {
      type: String,
      default: null,
      select: false,
    },
    emailOtpExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
    phoneOtpHash: {
      type: String,
      default: null,
      select: false,
    },
    phoneOtpExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
    otpLastSentAt: {
      email: { type: Date, default: null },
      phone: { type: Date, default: null },
    },
    otpAttempts: {
      email: { type: Number, default: 0 },
      phone: { type: Number, default: 0 },
    },
    role: {
      type: String,
      enum: USER_ROLES,
      default: 'citizen',
      index: true,
    },
    // Citizens are auto-verified; all responder/donor accounts require Admin approval
    isVerified: {
      type: Boolean,
      default: false,
      index: true,
    },
    verificationStatus: {
      type: String,
      enum: ['approved', 'pending', 'rejected'],
      default: 'pending',
    },
    verificationNote: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    // Prototype safety flag: all responder accounts represent simulated stations/teams
    isSimulated: {
      type: Boolean,
      default: true,
    },
    organizationName: {
      type: String,
      trim: true,
      maxlength: 160,
      default: '',
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    // Stored as GeoJSON [lng, lat]. Omit when unknown so 2dsphere sparse index stays clean.
    location: {
      type: geoPointSchema,
      default: undefined,
    },
    lastLocationUpdatedAt: {
      type: Date,
      default: null,
    },
    donorDetails: {
      type: donorDetailsSchema,
      default: undefined,
    },
    bloodStock: {
      type: bloodStockSchema,
      default: undefined,
    },
  },
  {
    timestamps: true,
  }
);

// Geospatial index for finding nearest police, ambulance, hospital, rescue, donor
userSchema.index({ location: '2dsphere' }, { sparse: true });
userSchema.index({ role: 1, isVerified: 1, isAvailable: 1 });

userSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    phone: this.phone,
    role: this.role,
    isVerified: this.isVerified,
    emailVerified: Boolean(this.emailVerified),
    phoneVerified: Boolean(this.phoneVerified),
    verificationStatus: this.verificationStatus,
    verificationNote: this.verificationNote,
    isSimulated: this.isSimulated,
    organizationName: this.organizationName,
    isAvailable: this.isAvailable,
    location: fromGeoPoint(this.location),
    lastLocationUpdatedAt: this.lastLocationUpdatedAt,
    donorDetails: this.donorDetails || null,
    bloodStock: this.bloodStock || null,
    createdAt: this.createdAt,
  };
};

export const User = mongoose.model('User', userSchema);
