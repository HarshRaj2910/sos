import mongoose from 'mongoose';
import { z } from 'zod';
import { Dispatch } from '../models/Dispatch.js';
import { getIO } from '../config/socket.js';
import { fromGeoPoint } from '../utils/geo.js';
import { recomputeSOSStatus } from '../services/routingService.js';
import { escalateDispatch } from '../services/escalationService.js';

export const updateDispatchStatusSchema = z.object({
  status: z.enum(['EN_ROUTE', 'COMPLETED']),
});

function serializeDispatchForResponder(d, userId) {
  return {
    id: d._id.toString(),
    alertId: d.alertId._id ? d.alertId._id.toString() : d.alertId.toString(),
    serviceType: d.serviceType,
    status: d.status,
    escalationLevel: d.escalationLevel,
    escalateAt: d.escalateAt,
    acceptedAt: d.acceptedAt,
    completedAt: d.completedAt,
    isCurrentCandidate: d.currentCandidateId?.toString() === userId.toString(),
    isAcceptedByMe: d.acceptedBy?.toString() === userId.toString(),
    createdAt: d.createdAt,
  };
}

/**
 * GET /api/dispatches/my-queue
 */
export async function getMyQueue(req, res, next) {
  try {
    const dispatches = await Dispatch.find({
      $or: [
        { currentCandidateId: req.user._id },
        { acceptedBy: req.user._id },
        { offeredTo: req.user._id },
      ],
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate({
        path: 'alertId',
        populate: { path: 'createdBy', select: 'name email phone' },
      });

    const items = dispatches
      .filter((d) => d.alertId)
      .map((d) => ({
        dispatch: serializeDispatchForResponder(d, req.user._id),
        alert: d.alertId.toSafeJSON(),
      }));

    return res.json({
      success: true,
      count: items.length,
      items,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/dispatches/:id/accept
 * ATOMIC accept: if two responders tap Accept simultaneously, MongoDB guarantees
 * only ONE wins and the other cleanly gets HTTP 409.
 */
export async function acceptDispatch(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid dispatch ID.' });
    }

    const now = new Date();
    const updated = await Dispatch.findOneAndUpdate(
      {
        _id: req.params.id,
        status: 'PENDING',
        serviceType: req.user.role,
        offeredTo: req.user._id,
      },
      {
        $set: {
          status: 'ACCEPTED',
          acceptedBy: req.user._id,
          acceptedAt: now,
          escalateAt: null,
        },
        $push: {
          history: {
            action: 'ACCEPTED',
            actorId: req.user._id,
            note: `Accepted atomically by ${req.user.organizationName || req.user.name}.`,
            at: now,
          },
        },
      },
      { new: true }
    );

    if (!updated) {
      return res.status(409).json({
        success: false,
        message: 'This alert was already accepted by another unit or is no longer pending.',
      });
    }

    const alert = await recomputeSOSStatus(updated.alertId);
    const io = getIO();

    if (io && alert) {
      const responderPublic = {
        id: req.user._id.toString(),
        name: req.user.organizationName || req.user.name,
        phone: req.user.phone,
        location: fromGeoPoint(req.user.location),
      };

      const dispatchPayload = {
        id: updated._id.toString(),
        serviceType: updated.serviceType,
        status: updated.status,
        acceptedAt: updated.acceptedAt,
        responder: responderPublic,
      };

      io.to(`alert:${alert._id.toString()}`).emit('sos:status_updated', {
        alert: alert.toSafeJSON(),
        dispatch: dispatchPayload,
      });

      io.to('admin:ops').emit('sos:status_updated', {
        alert: alert.toSafeJSON(),
        dispatch: dispatchPayload,
      });

      // Notify any other responders who had been offered this dispatch
      for (const uid of updated.offeredTo) {
        if (uid.toString() !== req.user._id.toString()) {
          io.to(`user:${uid.toString()}`).emit('dispatch:cancelled', {
            dispatchId: updated._id.toString(),
            alertId: alert._id.toString(),
            reason: 'ACCEPTED_BY_OTHER',
          });
        }
      }
    }

    return res.json({
      success: true,
      message: 'Dispatch accepted. Citizen can now see your live status.',
      dispatch: serializeDispatchForResponder(updated, req.user._id),
      alert: alert ? alert.toSafeJSON() : null,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/dispatches/:id/decline
 * Immediately escalates to the next nearest unit instead of waiting 60 seconds.
 */
export async function declineDispatch(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid dispatch ID.' });
    }

    const existing = await Dispatch.findOne({
      _id: req.params.id,
      status: 'PENDING',
      currentCandidateId: req.user._id,
    });

    if (!existing) {
      return res.status(409).json({
        success: false,
        message: 'This dispatch is no longer pending for you.',
      });
    }

    const result = await escalateDispatch(existing._id, {
      reason: 'DECLINED',
      actorId: req.user._id,
    });

    return res.json({
      success: true,
      message:
        result?.status === 'EXHAUSTED'
          ? 'Declined. No other available units left — Admin has been alerted.'
          : 'Declined. Escalated to the next nearest unit immediately.',
      dispatch: result ? serializeDispatchForResponder(result, req.user._id) : null,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/dispatches/:id/status
 * Only the responder who accepted the dispatch can mark EN_ROUTE or COMPLETED.
 */
export async function updateDispatchStatus(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid dispatch ID.' });
    }

    const { status } = req.body;
    const allowedFrom = status === 'EN_ROUTE' ? ['ACCEPTED'] : ['ACCEPTED', 'EN_ROUTE'];
    const now = new Date();

    const setFields = { status };
    if (status === 'COMPLETED') {
      setFields.completedAt = now;
    }

    const updated = await Dispatch.findOneAndUpdate(
      {
        _id: req.params.id,
        acceptedBy: req.user._id,
        status: { $in: allowedFrom },
      },
      {
        $set: setFields,
        $push: {
          history: {
            action: status,
            actorId: req.user._id,
            note: `Status updated to ${status}.`,
            at: now,
          },
        },
      },
      { new: true }
    );

    if (!updated) {
      return res.status(409).json({
        success: false,
        message: 'Cannot update status. Make sure you accepted this dispatch.',
      });
    }

    const alert = await recomputeSOSStatus(updated.alertId);
    const io = getIO();

    if (io && alert) {
      const dispatchPayload = {
        id: updated._id.toString(),
        serviceType: updated.serviceType,
        status: updated.status,
        acceptedAt: updated.acceptedAt,
        completedAt: updated.completedAt,
        responder: {
          id: req.user._id.toString(),
          name: req.user.organizationName || req.user.name,
          phone: req.user.phone,
          location: fromGeoPoint(req.user.location),
        },
      };

      io.to(`alert:${alert._id.toString()}`).emit('sos:status_updated', {
        alert: alert.toSafeJSON(),
        dispatch: dispatchPayload,
      });

      io.to('admin:ops').emit('sos:status_updated', {
        alert: alert.toSafeJSON(),
        dispatch: dispatchPayload,
      });
    }

    return res.json({
      success: true,
      message: `Dispatch marked as ${status}.`,
      dispatch: serializeDispatchForResponder(updated, req.user._id),
      alert: alert ? alert.toSafeJSON() : null,
    });
  } catch (err) {
    next(err);
  }
}
