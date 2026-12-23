import { Dispatch } from '../models/Dispatch.js';
import { SOSAlert } from '../models/SOSAlert.js';
import { getIO } from '../config/socket.js';
import {
  ESCALATION_WINDOW_MS,
  buildServiceFilter,
  findNearestResponder,
} from './routingService.js';

/**
 * Escalates a single PENDING dispatch to the next nearest un-notified responder
 * and alerts the Admin room. Safe against concurrent triggers.
 */
export async function escalateDispatch(
  dispatchId,
  { reason = 'TIMEOUT_60S', actorId = null } = {}
) {
  const now = new Date();

  // For timeout-driven escalations, atomically lock the escalateAt window
  // so two scanner ticks can never double-escalate the same dispatch.
  const claimFilter =
    reason === 'TIMEOUT_60S'
      ? { _id: dispatchId, status: 'PENDING', escalateAt: { $lte: now } }
      : { _id: dispatchId, status: 'PENDING' };

  const claimed = await Dispatch.findOneAndUpdate(
    claimFilter,
    { $set: { escalateAt: null } },
    { new: true }
  );

  if (!claimed) return null;

  const alert = await SOSAlert.findById(claimed.alertId).populate(
    'createdBy',
    'name email phone'
  );
  if (!alert) return null;

  const previousCandidateId = claimed.currentCandidateId;
  const extraFilter = buildServiceFilter(claimed.serviceType, alert);

  const { responder: nextResponder } = await findNearestResponder({
    serviceType: claimed.serviceType,
    location: alert.location,
    excludeIds: claimed.offeredTo,
    extraFilter,
  });

  const io = getIO();

  if (nextResponder) {
    claimed.offeredTo.push(nextResponder._id);
    claimed.currentCandidateId = nextResponder._id;
    claimed.escalationLevel += 1;
    claimed.escalateAt = new Date(now.getTime() + ESCALATION_WINDOW_MS);
    claimed.history.push({
      action: reason === 'DECLINED' ? 'DECLINED_AND_ESCALATED' : 'ESCALATED_60S',
      actorId: actorId || previousCandidateId || null,
      note: `Escalated (level ${claimed.escalationLevel}) to next nearest ${claimed.serviceType}.`,
      at: now,
    });
    await claimed.save();

    if (io) {
      const payload = {
        dispatch: {
          id: claimed._id.toString(),
          alertId: alert._id.toString(),
          serviceType: claimed.serviceType,
          status: claimed.status,
          escalationLevel: claimed.escalationLevel,
          escalateAt: claimed.escalateAt,
          isCurrentCandidate: true,
          isAcceptedByMe: false,
          createdAt: claimed.createdAt,
        },
        alert: alert.toSafeJSON(),
      };

      io.to(`user:${nextResponder._id.toString()}`).emit('dispatch:new', payload);

      if (previousCandidateId) {
        io.to(`user:${previousCandidateId.toString()}`).emit('dispatch:escalated', {
          dispatchId: claimed._id.toString(),
          alertId: alert._id.toString(),
          reason,
        });
      }

      io.to('admin:ops').emit('admin:escalation', {
        dispatchId: claimed._id.toString(),
        alertId: alert._id.toString(),
        shortCode: alert.shortCode,
        serviceType: claimed.serviceType,
        escalationLevel: claimed.escalationLevel,
        reason,
        status: 'PENDING',
        assignedName: nextResponder.organizationName || nextResponder.name,
        at: now.toISOString(),
      });
    }
  } else {
    claimed.status = 'EXHAUSTED';
    claimed.currentCandidateId = null;
    claimed.escalateAt = null;
    claimed.history.push({
      action: 'EXHAUSTED',
      actorId: actorId || previousCandidateId || null,
      note: `No more verified available ${claimed.serviceType} units left to notify (${reason}).`,
      at: now,
    });
    await claimed.save();

    if (io) {
      if (previousCandidateId) {
        io.to(`user:${previousCandidateId.toString()}`).emit('dispatch:escalated', {
          dispatchId: claimed._id.toString(),
          alertId: alert._id.toString(),
          reason,
        });
      }

      io.to('admin:ops').emit('admin:escalation', {
        dispatchId: claimed._id.toString(),
        alertId: alert._id.toString(),
        shortCode: alert.shortCode,
        serviceType: claimed.serviceType,
        escalationLevel: claimed.escalationLevel,
        reason,
        status: 'EXHAUSTED',
        assignedName: null,
        at: now.toISOString(),
      });

      io.to(`alert:${alert._id.toString()}`).emit('sos:status_updated', {
        alert: alert.toSafeJSON(),
      });
    }
  }

  return claimed;
}

let scannerTimer = null;

/**
 * Starts a persistent escalation scanner that checks MongoDB every 5 seconds.
 * Because escalateAt is stored in MongoDB, timers survive server restarts.
 */
export function startEscalationScanner(intervalMs = 5000) {
  if (scannerTimer) return scannerTimer;

  scannerTimer = setInterval(async () => {
    try {
      const now = new Date();
      const overdue = await Dispatch.find({
        status: 'PENDING',
        escalateAt: { $ne: null, $lte: now },
      })
        .select('_id')
        .limit(20);

      for (const item of overdue) {
        await escalateDispatch(item._id, { reason: 'TIMEOUT_60S' });
      }
    } catch (err) {
      console.error('[ESCALATION] Scanner error:', err.message);
    }
  }, intervalMs);

  console.log(`[ESCALATION] 60s escalation scanner active (tick: ${intervalMs}ms)`);
  return scannerTimer;
}

export function stopEscalationScanner() {
  if (scannerTimer) {
    clearInterval(scannerTimer);
    scannerTimer = null;
  }
}
