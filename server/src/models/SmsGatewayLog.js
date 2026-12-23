import mongoose from 'mongoose';

const smsGatewayLogSchema = new mongoose.Schema(
  {
    fromNumber: {
      type: String,
      trim: true,
      maxlength: 25,
      default: 'UNKNOWN',
    },
    rawBody: {
      type: String,
      required: true,
      maxlength: 320,
    },
    clientEventId: {
      type: String,
      default: '',
      index: true,
    },
    parsedAlertId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SOSAlert',
      default: null,
    },
    shortCode: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['RECEIVED', 'DUPLICATE_IGNORED', 'PARSE_ERROR'],
      required: true,
    },
    note: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

smsGatewayLogSchema.index({ createdAt: -1 });

export const SmsGatewayLog = mongoose.model('SmsGatewayLog', smsGatewayLogSchema);
