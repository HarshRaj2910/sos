import { z } from 'zod';
import { SOSAlert } from '../models/SOSAlert.js';
import { SmsGatewayLog } from '../models/SmsGatewayLog.js';
import { parseCompactSms } from '../services/smsParserService.js';
import { routeAlertServices } from '../services/routingService.js';
import { generateShortCode } from '../utils/shortCode.js';
import { toGeoPoint } from '../utils/geo.js';
import { getIO } from '../config/socket.js';

export const inboundSmsSchema = z.object({
  fromNumber: z.string().trim().max(25).optional().default('+919000099999'),
  rawBody: z.string().trim().min(4).max(320),
});

/**
 * POST /api/sms-gateway/inbound
 * Simulated SMS gateway webhook for Android offline fallback demos.
 * Uses the same clientEventId uniqueness so SMS + internet retries never duplicate.
 */
export async function receiveInboundSms(req, res, next) {
  try {
    // Optional shared demo secret check when configured in server/.env
    const configuredKey = process.env.SMS_GATEWAY_KEY || '';
    if (configuredKey) {
      const provided = req.headers['x-sms-gateway-key'];
      if (provided !== configuredKey) {
        return res.status(401).json({
          success: false,
          message: 'Invalid SMS gateway key.',
        });
      }
    }

    const { fromNumber, rawBody } = req.body;
    const parsed = parseCompactSms(rawBody);
    const io = getIO();

    if (!parsed.ok) {
      const log = await SmsGatewayLog.create({
        fromNumber,
        rawBody,
        status: 'PARSE_ERROR',
        note: parsed.error,
      });

      if (io) io.to('admin:ops').emit('admin:sms_received', { log });

      return res.status(400).json({
        success: false,
        message: parsed.error,
        log,
      });
    }

    const { clientEventId, lat, lng, emergencyType } = parsed.data;

    // Deduplicate against any existing web/offline/SMS SOS with the same clientEventId
    const existing = await SOSAlert.findOne({ clientEventId });
    if (existing) {
      const log = await SmsGatewayLog.create({
        fromNumber,
        rawBody,
        clientEventId,
        parsedAlertId: existing._id,
        shortCode: existing.shortCode,
        status: 'DUPLICATE_IGNORED',
        note: `Matched existing alert ${existing.shortCode}. No duplicate created.`,
      });

      if (io) io.to('admin:ops').emit('admin:sms_received', { log });

      return res.status(200).json({
        success: true,
        duplicate: true,
        message: `SMS matched existing alert ${existing.shortCode} (no duplicate created).`,
        alert: existing.toSafeJSON(),
        log,
      });
    }

    const alert = await SOSAlert.create({
      clientEventId,
      shortCode: generateShortCode(),
      guestContact: {
        name: 'SMS Fallback Sender',
        phone: fromNumber,
      },
      source: 'android_sms',
      location: toGeoPoint(lat, lng),
      emergencyType,
      status: 'RECEIVED',
    });

    await routeAlertServices(alert);

    const log = await SmsGatewayLog.create({
      fromNumber,
      rawBody,
      clientEventId,
      parsedAlertId: alert._id,
      shortCode: alert.shortCode,
      status: 'RECEIVED',
      note: 'Simulated SMS parsed and routed to nearest verified responders.',
    });

    if (io) io.to('admin:ops').emit('admin:sms_received', { log });

    return res.status(201).json({
      success: true,
      duplicate: false,
      message: `Simulated SMS confirmed and routed as ${alert.shortCode}.`,
      alert: alert.toSafeJSON(),
      log,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/sms-gateway/logs (Admin only)
 */
export async function listSmsLogs(_req, res, next) {
  try {
    const logs = await SmsGatewayLog.find().sort({ createdAt: -1 }).limit(50);
    return res.json({
      success: true,
      logs,
    });
  } catch (err) {
    next(err);
  }
}
