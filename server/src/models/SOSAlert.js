import mongoose from 'mongoose';
import { BLOOD_GROUPS } from '../utils/bloodGroups.js';
import { fromGeoPoint } from '../utils/geo.js';

export const EMERGENCY_TYPES = [
  'unknown',
  'fire',
  'medical',
  'accident',
  'flood',
  'cyclone',
  'building_collapse',
  'blood_request',
];

export const SEVERITY_LEVELS = ['low', 'medium', 'high', 'critical'];

// Note: NOT_SENT exists ONLY on the client device before server confirmation.
export const SOS_STATUSES = ['RECEIVED', 'ACCEPTED', 'COMPLETED'];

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
    },
  },
  { _id: false }
);

const aiTriageSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ['none', 'pending', 'done', 'failed'],
      default: 'none',
    },
    language: { type: String, default: '' },
    suggestedType: { type: String, default: '' },
    suggestedSeverity: { type: String, default: '' },
    summary: { type: String, default: '' },
    processedAt: { type: Date, default: null },
  },
  { _id: false }
);

const sosAlertSchema = new mongoose.Schema(
  {
    // Unique ID created on the device so offline retries / SMS replays never duplicate
    clientEventId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 100,
    },
    shortCode: {
      type: String,
      required: true,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    guestContact: {
      name: { type: String, trim: true, maxlength: 100, default: '' },
      email: { type: String, trim: true, lowercase: true, maxlength: 160, default: '' },
      phone: { type: String, trim: true, maxlength: 20, default: '' },
    },
    guestAccessToken: {
      type: String,
      default: null,
      select: false,
    },
    source: {
      type: String,
      enum: ['web', 'pwa_offline_sync', 'android_sms'],
      default: 'web',
    },
    location: {
      type: geoPointSchema,
      required: true,
    },
    accuracyMeters: {
      type: Number,
      default: null,
      min: 0,
    },
    emergencyType: {
      type: String,
      enum: EMERGENCY_TYPES,
      default: 'unknown',
    },
    severity: {
      type: String,
      enum: SEVERITY_LEVELS,
      default: 'high', // Safe default: never start low during an emergency
    },
    peopleCount: {
      type: Number,
      default: 1,
      min: 1,
      max: 1000,
    },
    hasInjuries: {
      type: Boolean,
      default: false,
    },
    needsBlood: {
      type: Boolean,
      default: false,
    },
    bloodGroupNeeded: {
      type: String,
      enum: [...BLOOD_GROUPS, ''],
      default: '',
    },
    descriptionText: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    voiceNoteFile: {
      type: String,
      default: '',
    },
    voiceNoteMime: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: SOS_STATUSES,
      default: 'RECEIVED',
      index: true,
    },
    aiTriage: {
      type: aiTriageSchema,
      default: () => ({ status: 'none' }),
    },
  },
  {
    timestamps: true,
  }
);

sosAlertSchema.index({ location: '2dsphere' });
sosAlertSchema.index({ createdAt: -1 });

sosAlertSchema.methods.toSafeJSON = function toSafeJSON() {
  const owner =
    this.createdBy && typeof this.createdBy === 'object' && this.createdBy.email !== undefined
      ? this.createdBy
      : null;

  const reporter = {
    name: this.guestContact?.name || owner?.name || 'Guest Citizen',
    email: this.guestContact?.email || owner?.email || '',
    phone: this.guestContact?.phone || owner?.phone || '',
    isGuest: !this.createdBy,
  };

  return {
    id: this._id.toString(),
    clientEventId: this.clientEventId,
    shortCode: this.shortCode,
    source: this.source,
    location: fromGeoPoint(this.location),
    accuracyMeters: this.accuracyMeters,
    emergencyType: this.emergencyType,
    severity: this.severity,
    peopleCount: this.peopleCount,
    hasInjuries: this.hasInjuries,
    needsBlood: this.needsBlood,
    bloodGroupNeeded: this.bloodGroupNeeded,
    descriptionText: this.descriptionText,
    hasVoiceNote: Boolean(this.voiceNoteFile),
    voiceNoteUrl: this.voiceNoteFile ? `/api/sos/${this._id}/voice-note` : null,
    guestContact: this.guestContact,
    reporter,
    status: this.status,
    aiTriage: this.aiTriage,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

export const SOSAlert = mongoose.model('SOSAlert', sosAlertSchema);
