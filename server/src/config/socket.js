import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { env } from './env.js';
import { User } from '../models/User.js';
import { SOSAlert } from '../models/SOSAlert.js';
import { Dispatch } from '../models/Dispatch.js';
import { safeTokenEquals } from '../utils/shortCode.js';
import { isValidLatLng, toGeoPoint } from '../utils/geo.js';

let ioInstance = null;

/**
 * Initializes Socket.io with authenticated rooms.
 * - Logged-in users send `{ auth: { token: JWT } }` -> joins `user:<id>` (and `admin:ops` if admin)
 * - Guest citizens send `{ auth: { alertId, guestToken } }` -> joins ONLY `alert:<alertId>`
 */
export function initSocket(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: env.clientOrigin,
      credentials: true,
    },
  });

  ioInstance.use(async (socket, next) => {
    try {
      const { token, alertId, guestToken } = socket.handshake.auth || {};

      // Mode 1: Logged-in user (citizen, responder, donor, admin)
      if (token) {
        const payload = jwt.verify(token, env.jwtSecret);
        const user = await User.findById(payload.sub);
        if (!user) {
          return next(new Error('Unauthorized: user not found'));
        }
        socket.data.authType = 'user';
        socket.data.user = user;
        return next();
      }

      // Mode 2: Guest citizen watching their own SOS alert
      if (alertId && guestToken && mongoose.isValidObjectId(alertId)) {
        const alert = await SOSAlert.findById(alertId).select('+guestAccessToken');
        if (alert && alert.guestAccessToken && safeTokenEquals(alert.guestAccessToken, guestToken)) {
          socket.data.authType = 'guest';
          socket.data.guestAlertId = alert._id.toString();
          return next();
        }
        return next(new Error('Unauthorized: invalid guest alert credentials'));
      }

      return next(new Error('Unauthorized: authentication required'));
    } catch {
      return next(new Error('Unauthorized: invalid session'));
    }
  });

  ioInstance.on('connection', (socket) => {
    if (socket.data.authType === 'user') {
      const user = socket.data.user;
      socket.join(`user:${user._id.toString()}`);

      if (user.role === 'admin') {
        socket.join('admin:ops');
      }

      console.log(`[SOCKET] User connected: ${user.role} (${user.email})`);

      // Allow authenticated user to watch an alert room only if authorized
      socket.on('alert:join', async ({ alertId: targetAlertId } = {}) => {
        if (!mongoose.isValidObjectId(targetAlertId)) return;
        if (user.role === 'admin') {
          socket.join(`alert:${targetAlertId}`);
          return;
        }
        const alert = await SOSAlert.findById(targetAlertId);
        if (!alert) return;
        if (alert.createdBy && alert.createdBy.toString() === user._id.toString()) {
          socket.join(`alert:${targetAlertId}`);
          return;
        }
        // Responders offered or assigned this alert may also join
        const dispatch = await Dispatch.findOne({
          alertId: targetAlertId,
          $or: [{ offeredTo: user._id }, { acceptedBy: user._id }],
        });
        if (dispatch) {
          socket.join(`alert:${targetAlertId}`);
        }
      });

      // Live responder GPS tracking: only accepted responder may broadcast location
      let lastLocationEmitAt = 0;
      socket.on('responder:location_update', async ({ dispatchId, lat, lng } = {}) => {
        try {
          const nowMs = Date.now();
          if (nowMs - lastLocationEmitAt < 1000) return; // gentle 1s throttle

          if (!mongoose.isValidObjectId(dispatchId) || !isValidLatLng(lat, lng)) {
            return;
          }

          const dispatch = await Dispatch.findOne({
            _id: dispatchId,
            acceptedBy: user._id,
            status: { $in: ['ACCEPTED', 'EN_ROUTE'] },
          });
          if (!dispatch) return;

          lastLocationEmitAt = nowMs;

          await User.findByIdAndUpdate(user._id, {
            $set: {
              location: toGeoPoint(lat, lng),
              lastLocationUpdatedAt: new Date(nowMs),
            },
          });

          const payload = {
            dispatchId: dispatch._id.toString(),
            alertId: dispatch.alertId.toString(),
            serviceType: dispatch.serviceType,
            responderName: user.organizationName || user.name,
            location: { lat, lng },
            updatedAt: new Date(nowMs).toISOString(),
          };

          ioInstance.to(`alert:${dispatch.alertId.toString()}`).emit('responder:location', payload);
          ioInstance.to('admin:ops').emit('responder:location', payload);
        } catch (err) {
          console.warn('[SOCKET] Location update rejected:', err.message);
        }
      });
    } else if (socket.data.authType === 'guest') {
      socket.join(`alert:${socket.data.guestAlertId}`);
      console.log(`[SOCKET] Guest watching alert: ${socket.data.guestAlertId}`);
    }

    socket.on('disconnect', () => {
      console.log(`[SOCKET] Disconnected: ${socket.id}`);
    });
  });

  return ioInstance;
}

export function getIO() {
  return ioInstance;
}
