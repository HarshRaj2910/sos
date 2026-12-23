import mongoose from 'mongoose';

export const SERVICE_TYPES = [
  'police',
  'fire_station',
  'ambulance',
  'hospital',
  'blood_bank',
  'donor',
  'rescue_team',
];

export const DISPATCH_STATUSES = [
  'PENDING',
  'ACCEPTED',
  'EN_ROUTE',
  'COMPLETED',
  'EXHAUSTED',
];

const historyEntrySchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    note: { type: String, default: '' },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const dispatchSchema = new mongoose.Schema(
  {
    alertId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SOSAlert',
      required: true,
      index: true,
    },
    serviceType: {
      type: String,
      enum: SERVICE_TYPES,
      required: true,
    },
    // All responders notified so far (prevents re-alerting the same unit on escalation)
    offeredTo: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    // The current responder expected to accept right now
    currentCandidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    // Set atomically in Phase 3 when a responder wins the accept
    acceptedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    status: {
      type: String,
      enum: DISPATCH_STATUSES,
      default: 'PENDING',
      index: true,
    },
    escalationLevel: {
      type: Number,
      default: 0,
    },
    // Used by the 60-second escalation scanner (Phase 3)
    escalateAt: {
      type: Date,
      default: null,
      index: true,
    },
    acceptedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    history: {
      type: [historyEntrySchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

dispatchSchema.index({ alertId: 1, serviceType: 1 }, { unique: true });

export const Dispatch = mongoose.model('Dispatch', dispatchSchema);
