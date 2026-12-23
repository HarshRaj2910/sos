import { z } from 'zod';
import { User, RESPONDER_ROLES, OTP_REQUIRED_ROLES } from '../models/User.js';
import { SOSAlert } from '../models/SOSAlert.js';
import { Dispatch } from '../models/Dispatch.js';

export const verifyResponderSchema = z.object({
  status: z.enum(['approved', 'rejected', 'pending']),
  note: z.string().trim().max(300).optional().default(''),
});

/**
 * GET /api/admin/responders?status=pending&role=police
 */
export async function listResponders(req, res, next) {
  try {
    const filter = {
      role: { $in: RESPONDER_ROLES },
    };

    if (req.query.status && ['pending', 'approved', 'rejected'].includes(req.query.status)) {
      filter.verificationStatus = req.query.status;
    }

    if (req.query.role && RESPONDER_ROLES.includes(req.query.role)) {
      filter.role = req.query.role;
    }

    const responders = await User.find(filter).sort({ createdAt: -1 });

    return res.json({
      success: true,
      count: responders.length,
      responders: responders.map((user) => user.toSafeJSON()),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/admin/responders/:id/verify
 */
export async function verifyResponder(req, res, next) {
  try {
    const { status, note } = req.body;
    const responder = await User.findById(req.params.id);

    if (!responder || !RESPONDER_ROLES.includes(responder.role)) {
      return res.status(404).json({
        success: false,
        message: 'Responder account not found.',
      });
    }

    // Hard security gate: emergency organizations must verify BOTH Email & Phone OTP before approval
    if (
      status === 'approved' &&
      OTP_REQUIRED_ROLES.includes(responder.role) &&
      (!responder.emailVerified || !responder.phoneVerified)
    ) {
      const missing = [];
      if (!responder.emailVerified) missing.push('Email OTP');
      if (!responder.phoneVerified) missing.push('Phone OTP');
      return res.status(400).json({
        success: false,
        message: `Cannot approve yet. This ${responder.role.replace('_', ' ')} account must verify ${missing.join(' and ')} first.`,
      });
    }

    responder.verificationStatus = status;
    responder.isVerified = status === 'approved';
    responder.verificationNote = note || '';
    await responder.save();

    return res.json({
      success: true,
      message: `Responder status updated to ${status}.`,
      responder: responder.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/admin/overview
 * Shows active SOS alerts, escalated/exhausted dispatches, and responder counts.
 */
export async function getAdminOverview(_req, res, next) {
  try {
    const [pendingResponders, onDutyUsers, recentAlerts, escalatedDispatches] =
      await Promise.all([
        User.countDocuments({ role: { $in: RESPONDER_ROLES }, verificationStatus: 'pending' }),
        User.find({
          role: { $in: RESPONDER_ROLES },
          isVerified: true,
          isAvailable: true,
        }).sort({ role: 1, updatedAt: -1 }),
        SOSAlert.find()
          .sort({ createdAt: -1 })
          .limit(40)
          .populate('createdBy', 'name email phone'),
        Dispatch.find({
          $or: [{ escalationLevel: { $gt: 0 } }, { status: 'EXHAUSTED' }],
        })
          .sort({ updatedAt: -1 })
          .limit(30)
          .populate('alertId', 'shortCode emergencyType severity status')
          .populate('currentCandidateId', 'organizationName name role')
          .populate('acceptedBy', 'organizationName name role'),
      ]);

    return res.json({
      success: true,
      stats: {
        pendingResponders,
        onlineResponders: onDutyUsers.length,
        activeAlerts: recentAlerts.filter((a) => a.status !== 'COMPLETED').length,
        escalatedCount: escalatedDispatches.length,
      },
      onDutyUnits: onDutyUsers.map((u) => u.toSafeJSON()),
      recentAlerts: recentAlerts.map((a) => a.toSafeJSON()),
      escalations: escalatedDispatches
        .filter((d) => d.alertId)
        .map((d) => ({
          id: d._id.toString(),
          alertId: d.alertId._id.toString(),
          shortCode: d.alertId.shortCode,
          emergencyType: d.alertId.emergencyType,
          severity: d.alertId.severity,
          serviceType: d.serviceType,
          status: d.status,
          escalationLevel: d.escalationLevel,
          assignedName: d.acceptedBy
            ? d.acceptedBy.organizationName || d.acceptedBy.name
            : d.currentCandidateId
              ? d.currentCandidateId.organizationName || d.currentCandidateId.name
              : null,
          updatedAt: d.updatedAt,
        })),
    });
  } catch (err) {
    next(err);
  }
}
