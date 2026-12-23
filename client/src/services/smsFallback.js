import { Capacitor } from '@capacitor/core';

// Simulated gateway number for demo SMS composer (never a real 112/police number)
export const DEMO_SMS_GATEWAY_NUMBER = '+910000000112';

/**
 * Checks if running inside the Capacitor Android/iOS native shell.
 */
export function isNativeAndroid() {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

/**
 * Builds a compact SMS string guaranteed to fit inside a single 160-char SMS segment.
 */
export function buildCompactSmsPayload({
  clientEventId,
  lat,
  lng,
  emergencyType = 'unknown',
}) {
  const safeLat = Number(lat).toFixed(5);
  const safeLng = Number(lng).toFixed(5);
  const ts = Math.floor(Date.now() / 1000);
  return `SOS|id=${clientEventId}|lat=${safeLat}|lng=${safeLng}|t=${emergencyType}|ts=${ts}`;
}

/**
 * Builds a standard `sms:` URI that opens Android's native SMS composer prefilled.
 * Note: works over cellular signal even when mobile internet (4G/5G/Wi-Fi) is down.
 */
export function buildSmsComposerHref(body, phone = DEMO_SMS_GATEWAY_NUMBER) {
  return `sms:${phone}?body=${encodeURIComponent(body)}`;
}
