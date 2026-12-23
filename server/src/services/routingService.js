import { User } from '../models/User.js';
import { Dispatch } from '../models/Dispatch.js';
import { SOSAlert } from '../models/SOSAlert.js';
import { getIO } from '../config/socket.js';
import { getCompatibleDonorGroups } from '../utils/bloodGroups.js';

export const ESCALATION_WINDOW_MS = 60 * 1000; // 60 seconds

/**
 * Returns the list of service roles required for a given SOS alert.
 * Police is ALWAYS included.
 */
export function getRequiredServices(alert) {
  const services = new Set(['police']);

  switch (alert.emergencyType) {
    case 'fire':
      services.add('fire_station');
      services.add('ambulance');
      services.add('hospital');
      break;
    case 'medical':
    case 'accident':
      services.add('ambulance');
      services.add('hospital');
      break;
    case 'flood':
    case 'cyclone':
      services.add('rescue_team');
      if (alert.hasInjuries) {
        services.add('ambulance');
        services.add('hospital');
      }
      break;
    case 'building_collapse':
      services.add('rescue_team');
      services.add('ambulance');
      services.add('hospital');
      break;
    case 'blood_request':
      services.add('blood_bank');
      services.add('donor');
      break;
    default:
      if (alert.hasInjuries) {
        services.add('ambulance');
        services.add('hospital');
      }
      break;
  }

  if (alert.needsBlood) {
    services.add('blood_bank');
    services.add('donor');
  }

  return Array.from(services);
}

/**
 * Builds extra MongoDB filter for blood bank stock or compatible blood donors.
 */
export function buildServiceFilter(serviceType, alert) {
  if (serviceType === 'donor' && alert.bloodGroupNeeded) {
    const compatible = getCompatibleDonorGroups(alert.bloodGroupNeeded);
    if (compatible.length > 0) {
      return { 'donorDetails.bloodGroup': { $in: compatible } };
    }
  }

  if (serviceType === 'blood_bank' && alert.bloodGroupNeeded) {
    return { [`bloodStock.${alert.bloodGroupNeeded}`]: { $gt: 0 } };
  }

  return {};
}

/**
 * Finds the nearest verified, available responder for a given service role.
 * Excludes any user IDs already offered this dispatch (for escalation).
 */
export async function findNearestResponder({
  serviceType,
  location,
  excludeIds = [],
  extraFilter = {},
}) {
  const baseFilter = {
    role: serviceType,
    isVerified: true,
    verificationStatus: 'approved',
    isAvailable: true,
    _id: { $nin: excludeIds },
    ...extraFilter,
  };

  // Try strict filter first (e.g., blood bank with positive stock), then relaxed role filter
  const tryLookup = async (filter) => {
    try {
      const nearest = await User.findOne({
        ...filter,
        location: {
          $near: {
            $geometry: location,
          },
        },
      });
      if (nearest) {
        return { responder: nearest, matchedByGeo: true };
      }
    } catch (err) {
      console.warn(`[ROUTING] Geo lookup fallback for ${serviceType}:`, err.message);
    }

    const fallback = await User.findOne(filter).sort({ updatedAt: -1 });
    return fallback ? { responder: fallback, matchedByGeo: false } : null;
  };

  const strictHit = await tryLookup(baseFilter);
  if (strictHit) return strictHit;

  // For blood banks only, fall back to any verified blood bank even if stock wasn't updated yet
  if (serviceType === 'blood_bank' && Object.keys(extraFilter).length > 0) {
    const relaxedFilter = {
      role: 'blood_bank',
      isVerified: true,
      verificationStatus: 'approved',
      isAvailable: true,
      _id: { $nin: excludeIds },
    };
    const relaxedHit = await tryLookup(relaxedFilter);
    if (relaxedHit) return relaxedHit;
  }

  return { responder: null, matchedByGeo: false };
}

/**
 * Emits a dispatch offer to the responder and to the admin ops room.
 */
export function emitNewDispatch(dispatch, alert, responder) {
  const io = getIO();
  if (!io) return;

  const payload = {
    dispatch: {
      id: dispatch._id.toString(),
      alertId: alert._id.toString(),
      serviceType: dispatch.serviceType,
      status: dispatch.status,
      escalationLevel: dispatch.escalationLevel,
      escalateAt: dispatch.escalateAt,
      createdAt: dispatch.createdAt,
      isCurrentCandidate: true,
      isAcceptedByMe: false,
    },
    alert: alert.toSafeJSON(),
  };

  if (responder) {
    io.to(`user:${responder._id.toString()}`).emit('dispatch:new', payload);
  }

  io.to('admin:ops').emit('admin:new_sos', {
    ...payload,
    assignedName: responder ? responder.organizationName || responder.name : null,
  });
}

/**
 * Creates a dispatch for a single service type (idempotent per alertId + serviceType)
 * and pushes a live Socket.io notification to the nearest unit.
 */
export async function createOrEnsureDispatch({ alert, serviceType }) {
  const existing = await Dispatch.findOne({ alertId: alert._id, serviceType });
  if (existing) {
    return existing;
  }

  const extraFilter = buildServiceFilter(serviceType, alert);
  const { responder, matchedByGeo } = await findNearestResponder({
    serviceType,
    location: alert.location,
    extraFilter,
  });

  const now = new Date();
  const history = [];

  if (responder) {
    history.push({
      action: 'OFFERED',
      actorId: responder._id,
      note: matchedByGeo
        ? `Offered to nearest verified ${serviceType}.`
        : `Offered to verified ${serviceType} (no GPS set on responder).`,
      at: now,
    });
  } else {
    history.push({
      action: 'NO_UNIT_FOUND',
      note: `No verified available ${serviceType} found right now.`,
      at: now,
    });
  }

  const dispatch = await Dispatch.create({
    alertId: alert._id,
    serviceType,
    offeredTo: responder ? [responder._id] : [],
    currentCandidateId: responder ? responder._id : null,
    status: responder ? 'PENDING' : 'EXHAUSTED',
    escalationLevel: 0,
    escalateAt: responder ? new Date(now.getTime() + ESCALATION_WINDOW_MS) : null,
    history,
  });

  emitNewDispatch(dispatch, alert, responder);
  return dispatch;
}

/**
 * Initial routing when SOS is tapped (routes to Police right away).
 */
export async function routeSOSInitial(alert) {
  return routeAlertServices(alert);
}

/**
 * Additive multi-service routing: ensures every required service for the alert's
 * current details has an independent Dispatch. Never cancels active dispatches.
 */
export async function routeAlertServices(alert) {
  const services = getRequiredServices(alert);
  const created = [];
  for (const serviceType of services) {
    const dispatch = await createOrEnsureDispatch({ alert, serviceType });
    created.push(dispatch);
  }
  return created;
}

/**
 * Recomputes honest citizen-facing SOSAlert status from all independent Dispatches.
 */
export async function recomputeSOSStatus(alertId) {
  const dispatches = await Dispatch.find({ alertId });
  const active = dispatches.filter((d) => d.status !== 'EXHAUSTED');

  let nextStatus = 'RECEIVED';
  if (active.length > 0 && active.every((d) => d.status === 'COMPLETED')) {
    nextStatus = 'COMPLETED';
  } else if (
    active.some((d) => ['ACCEPTED', 'EN_ROUTE', 'COMPLETED'].includes(d.status))
  ) {
    nextStatus = 'ACCEPTED';
  }

  const alert = await SOSAlert.findByIdAndUpdate(
    alertId,
    { $set: { status: nextStatus } },
    { new: true }
  );

  return alert;
}
