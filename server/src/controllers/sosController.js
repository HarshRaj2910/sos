import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { z } from 'zod';
import { SOSAlert, EMERGENCY_TYPES } from '../models/SOSAlert.js';
import { Dispatch } from '../models/Dispatch.js';
import { BLOOD_GROUPS } from '../utils/bloodGroups.js';
import { toGeoPoint, fromGeoPoint } from '../utils/geo.js';
import {
  generateGuestToken,
  generateShortCode,
  safeTokenEquals,
} from '../utils/shortCode.js';
import { routeSOSInitial, routeAlertServices } from '../services/routingService.js';
import { scheduleAsyncTriage } from '../services/aiTriageService.js';
import { getIO } from '../config/socket.js';
import { VOICE_UPLOAD_DIR } from '../middleware/upload.js';

export const createSOSSchema = z.object({
  clientEventId: z.string().trim().min(6).max(100),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracyMeters: z.number().min(0).max(50000).nullable().optional(),
  source: z.enum(['web', 'pwa_offline_sync', 'android_sms']).optional().default('web'),
  guestName: z.string().trim().max(100).optional().default(''),
  guestEmail: z.string().trim().toLowerCase().max(160).optional().default(''),
  guestPhone: z.string().trim().max(20).optional().default(''),
});

export const updateDetailsSchema = z.object({
  emergencyType: z.enum(EMERGENCY_TYPES).optional(),
  peopleCount: z.number().int().min(1).max(1000).optional(),
  hasInjuries: z.boolean().optional(),
  needsBlood: z.boolean().optional(),
  bloodGroupNeeded: z.enum([...BLOOD_GROUPS, '']).optional(),
  descriptionText: z.string().trim().max(1000).optional(),
  guestName: z.string().trim().max(100).optional(),
  guestEmail: z.string().trim().toLowerCase().max(160).optional(),
  guestPhone: z.string().trim().max(20).optional(),
});

function checkIsOwner(req, alert) {
  const ownerId = alert.createdBy?._id
    ? alert.createdBy._id.toString()
    : alert.createdBy?.toString();
  if (req.user && ownerId && ownerId === req.user._id.toString()) {
    return true;
  }
  const guestToken = req.headers['x-guest-token'];
  if (
    typeof guestToken === 'string' &&
    alert.guestAccessToken &&
    safeTokenEquals(alert.guestAccessToken, guestToken)
  ) {
    return true;
  }
  return false;
}

/**
 * Formats dispatch info safely for citizens/guests.
 * Strict privacy rule: NEVER expose donor PII before the donor accepts.
 */
function formatDispatches(dispatches, viewerIsAdmin = false) {
  return dispatches.map((d) => {
    const isAccepted = ['ACCEPTED', 'EN_ROUTE', 'COMPLETED'].includes(d.status);
    const isDonor = d.serviceType === 'donor';
    const acceptedUser = d.acceptedBy && typeof d.acceptedBy === 'object' ? d.acceptedBy : null;
    const candidateUser =
      d.currentCandidateId && typeof d.currentCandidateId === 'object'
        ? d.currentCandidateId
        : null;

    let responder = null;
    if (acceptedUser && (isAccepted || viewerIsAdmin)) {
      responder = {
        id: acceptedUser._id.toString(),
        name: acceptedUser.organizationName || acceptedUser.name,
        phone: acceptedUser.phone,
        location: fromGeoPoint(acceptedUser.location),
      };
    } else if (candidateUser && (!isDonor || viewerIsAdmin)) {
      responder = {
        id: candidateUser._id.toString(),
        name: candidateUser.organizationName || candidateUser.name,
      };
    }

    return {
      id: d._id.toString(),
      serviceType: d.serviceType,
      status: d.status,
      escalationLevel: d.escalationLevel,
      escalateAt: d.escalateAt,
      acceptedAt: d.acceptedAt,
      completedAt: d.completedAt,
      responder,
      updatedAt: d.updatedAt,
    };
  });
}

async function emitAlertUpdate(alert, eventName = 'sos:details_updated') {
  const io = getIO();
  if (!io) return;

  const alertData = alert.toSafeJSON();
  io.to(`alert:${alert._id.toString()}`).emit(eventName, { alert: alertData });
  io.to('admin:ops').emit(eventName, { alert: alertData });

  const dispatches = await Dispatch.find({ alertId: alert._id });
  const userIds = new Set();
  for (const d of dispatches) {
    if (d.currentCandidateId) userIds.add(d.currentCandidateId.toString());
    if (d.acceptedBy) userIds.add(d.acceptedBy.toString());
  }
  for (const uid of userIds) {
    io.to(`user:${uid}`).emit(eventName, { alert: alertData });
  }
}

/**
 * POST /api/sos
 * Idempotent SOS creation. Guest or logged-in user allowed.
 */
export async function createSOS(req, res, next) {
  try {
    const {
      clientEventId,
      lat,
      lng,
      accuracyMeters,
      source,
      guestName,
      guestEmail,
      guestPhone,
    } = req.body;

    // Idempotency check: never create duplicate SOS on offline retry / double-tap
    const existing = await SOSAlert.findOne({ clientEventId })
      .select('+guestAccessToken')
      .populate('createdBy', 'name email phone');
    if (existing) {
      const dispatches = await Dispatch.find({ alertId: existing._id })
        .populate('acceptedBy', 'name organizationName phone location')
        .populate('currentCandidateId', 'name organizationName');

      const callerIsOwner = checkIsOwner(req, existing);
      return res.status(200).json({
        success: true,
        duplicate: true,
        message: 'SOS already received by server.',
        alert: existing.toSafeJSON(),
        dispatches: formatDispatches(dispatches, req.user?.role === 'admin'),
        // Only echo guestAccessToken if caller already proved ownership
        ...(callerIsOwner ? {} : {}),
      });
    }

    const guestAccessToken = req.user ? null : generateGuestToken();

    const alert = await SOSAlert.create({
      clientEventId,
      shortCode: generateShortCode(),
      createdBy: req.user ? req.user._id : null,
      guestContact: {
        name: guestName || req.user?.name || '',
        email: guestEmail || req.user?.email || '',
        phone: guestPhone || req.user?.phone || '',
      },
      guestAccessToken,
      source,
      location: toGeoPoint(lat, lng),
      accuracyMeters: typeof accuracyMeters === 'number' ? accuracyMeters : null,
      status: 'RECEIVED',
    });

    if (req.user) {
      await alert.populate('createdBy', 'name email phone');
    }

    // Immediately route to nearest verified police station (Phase 2)
    await routeSOSInitial(alert);

    const dispatches = await Dispatch.find({ alertId: alert._id })
      .populate('acceptedBy', 'name organizationName phone location')
      .populate('currentCandidateId', 'name organizationName');

    return res.status(201).json({
      success: true,
      duplicate: false,
      message: 'SOS confirmed and received by LifeLink server.',
      alert: alert.toSafeJSON(),
      guestAccessToken,
      dispatches: formatDispatches(dispatches, req.user?.role === 'admin'),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/sos/:id
 */
export async function getAlertById(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid alert ID.' });
    }

    const alert = await SOSAlert.findById(req.params.id)
      .select('+guestAccessToken')
      .populate('createdBy', 'name email phone');
    if (!alert) {
      return res.status(404).json({ success: false, message: 'SOS alert not found.' });
    }

    const viewerIsAdmin = req.user?.role === 'admin';
    const isOwner = checkIsOwner(req, alert);

    let isAssignedResponder = false;
    if (req.user && !viewerIsAdmin && !isOwner) {
      const match = await Dispatch.findOne({
        alertId: alert._id,
        $or: [{ offeredTo: req.user._id }, { acceptedBy: req.user._id }],
      });
      isAssignedResponder = Boolean(match);
    }

    if (!viewerIsAdmin && !isOwner && !isAssignedResponder) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to view this alert.',
      });
    }

    const dispatches = await Dispatch.find({ alertId: alert._id })
      .populate('acceptedBy', 'name organizationName phone location')
      .populate('currentCandidateId', 'name organizationName');

    return res.json({
      success: true,
      alert: alert.toSafeJSON(),
      dispatches: formatDispatches(dispatches, viewerIsAdmin),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/sos/:id/details
 * Allows owner (citizen or guest with x-guest-token) to add emergency details AFTER SOS is sent.
 */
export async function updateAlertDetails(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid alert ID.' });
    }

    const alert = await SOSAlert.findById(req.params.id)
      .select('+guestAccessToken')
      .populate('createdBy', 'name email phone');
    if (!alert) {
      return res.status(404).json({ success: false, message: 'SOS alert not found.' });
    }

    if (!checkIsOwner(req, alert)) {
      return res.status(403).json({
        success: false,
        message: 'Only the sender can update details for this SOS.',
      });
    }

    const {
      emergencyType,
      peopleCount,
      hasInjuries,
      needsBlood,
      bloodGroupNeeded,
      descriptionText,
      guestName,
      guestEmail,
      guestPhone,
    } = req.body;

    if (emergencyType !== undefined) alert.emergencyType = emergencyType;
    if (peopleCount !== undefined) alert.peopleCount = peopleCount;
    if (hasInjuries !== undefined) alert.hasInjuries = hasInjuries;
    if (needsBlood !== undefined) alert.needsBlood = needsBlood;
    if (bloodGroupNeeded !== undefined) alert.bloodGroupNeeded = bloodGroupNeeded;
    if (descriptionText !== undefined) alert.descriptionText = descriptionText;
    if (guestName !== undefined) alert.guestContact.name = guestName;
    if (guestEmail !== undefined) alert.guestContact.email = guestEmail;
    if (guestPhone !== undefined) alert.guestContact.phone = guestPhone;

    // Promote severity safely when injuries or collapse are reported
    if (alert.emergencyType === 'building_collapse' || (alert.hasInjuries && alert.peopleCount >= 3)) {
      alert.severity = 'critical';
    }

    await alert.save();

    // Additive multi-service routing: adds ambulance/hospital/rescue/blood/donor
    // without cancelling the existing Police dispatch
    await routeAlertServices(alert);

    await emitAlertUpdate(alert, 'sos:details_updated');

    // Run EN/HI/BN AI triage strictly asynchronously — NEVER blocks or delays the response
    if (descriptionText && descriptionText.trim()) {
      scheduleAsyncTriage(alert._id);
    }

    const dispatches = await Dispatch.find({ alertId: alert._id })
      .populate('acceptedBy', 'name organizationName phone location')
      .populate('currentCandidateId', 'name organizationName');

    return res.json({
      success: true,
      message: 'Emergency details updated and matching services notified.',
      alert: alert.toSafeJSON(),
      dispatches: formatDispatches(dispatches, false),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/sos/:id/voice-note
 */
export async function uploadVoiceNote(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      if (req.file?.path) fs.unlink(req.file.path, () => {});
      return res.status(400).json({ success: false, message: 'Invalid alert ID.' });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please attach an audio file.' });
    }

    const alert = await SOSAlert.findById(req.params.id)
      .select('+guestAccessToken')
      .populate('createdBy', 'name email phone');
    if (!alert) {
      fs.unlink(req.file.path, () => {});
      return res.status(404).json({ success: false, message: 'SOS alert not found.' });
    }

    if (!checkIsOwner(req, alert)) {
      fs.unlink(req.file.path, () => {});
      return res.status(403).json({
        success: false,
        message: 'Only the sender can upload a voice note for this SOS.',
      });
    }

    // Remove previous audio file if replaced
    if (alert.voiceNoteFile) {
      const oldPath = path.join(VOICE_UPLOAD_DIR, path.basename(alert.voiceNoteFile));
      fs.unlink(oldPath, () => {});
    }

    alert.voiceNoteFile = req.file.filename;
    alert.voiceNoteMime = req.file.mimetype;
    await alert.save();

    await emitAlertUpdate(alert, 'sos:details_updated');

    return res.json({
      success: true,
      message: 'Voice note attached to SOS.',
      alert: alert.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/sos/:id/voice-note
 * Protected audio streaming (never exposed publicly).
 */
export async function getVoiceNote(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid alert ID.' });
    }

    const alert = await SOSAlert.findById(req.params.id)
      .select('+guestAccessToken')
      .populate('createdBy', 'name email phone');
    if (!alert || !alert.voiceNoteFile) {
      return res.status(404).json({ success: false, message: 'Voice note not found.' });
    }

    // Allow auth via query token ONLY for <audio src="..."> compatibility on responder/owner UI
    const queryGuestToken = req.query.guestToken;
    const isAdmin = req.user?.role === 'admin';
    const isOwner =
      checkIsOwner(req, alert) ||
      (typeof queryGuestToken === 'string' &&
        alert.guestAccessToken &&
        safeTokenEquals(alert.guestAccessToken, queryGuestToken));

    let isAssignedResponder = false;
    if (req.user && !isAdmin && !isOwner) {
      const match = await Dispatch.findOne({
        alertId: alert._id,
        $or: [{ offeredTo: req.user._id }, { acceptedBy: req.user._id }],
      });
      isAssignedResponder = Boolean(match);
    }

    if (!isAdmin && !isOwner && !isAssignedResponder) {
      return res.status(403).json({ success: false, message: 'Not authorized to access this audio.' });
    }

    const safeFile = path.basename(alert.voiceNoteFile);
    const fullPath = path.join(VOICE_UPLOAD_DIR, safeFile);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ success: false, message: 'Audio file missing on server.' });
    }

    res.setHeader('Content-Type', alert.voiceNoteMime || 'audio/webm');
    return res.sendFile(fullPath);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/sos/mine
 * Returns alerts created by the currently logged-in citizen.
 */
export async function getMyAlerts(req, res, next) {
  try {
    const alerts = await SOSAlert.find({ createdBy: req.user._id })
      .sort({ createdAt: -1 })
      .limit(20);

    return res.json({
      success: true,
      alerts: alerts.map((a) => a.toSafeJSON()),
    });
  } catch (err) {
    next(err);
  }
}
