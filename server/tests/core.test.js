import test from 'node:test';
import assert from 'node:assert/strict';

import { toGeoPoint, fromGeoPoint, isValidLatLng } from '../src/utils/geo.js';
import { getCompatibleDonorGroups } from '../src/utils/bloodGroups.js';
import { safeTokenEquals } from '../src/utils/shortCode.js';
import { parseCompactSms } from '../src/services/smsParserService.js';
import { getRequiredServices } from '../src/services/routingService.js';
import { keywordTriage } from '../src/services/aiTriageService.js';

test('GeoJSON helpers preserve [lng, lat] order without swapping', () => {
  const point = toGeoPoint(22.5726, 88.3639);
  assert.deepEqual(point, {
    type: 'Point',
    coordinates: [88.3639, 22.5726],
  });
  assert.deepEqual(fromGeoPoint(point), { lat: 22.5726, lng: 88.3639 });
  assert.equal(isValidLatLng(22.5726, 88.3639), true);
  assert.equal(isValidLatLng(95, 88.3639), false);
  assert.equal(isValidLatLng(22.5726, 200), false);
});

test('Blood compatibility matrix matches medical rules', () => {
  assert.deepEqual(getCompatibleDonorGroups('O-'), ['O-']);
  assert.deepEqual(getCompatibleDonorGroups('A+'), ['O-', 'O+', 'A-', 'A+']);
  assert.equal(getCompatibleDonorGroups('AB+').length, 8);
  assert.deepEqual(getCompatibleDonorGroups('INVALID'), []);
});

test('safeTokenEquals checks tokens safely', () => {
  assert.equal(safeTokenEquals('abc123', 'abc123'), true);
  assert.equal(safeTokenEquals('abc123', 'abc124'), false);
  assert.equal(safeTokenEquals('short', 'muchlonger'), false);
});

test('parseCompactSms parses valid Android fallback payload', () => {
  const res = parseCompactSms(
    'SOS|id=uuid-12345678|lat=22.57260|lng=88.36390|t=flood|ts=1734789000'
  );
  assert.equal(res.ok, true);
  assert.deepEqual(res.data, {
    clientEventId: 'uuid-12345678',
    lat: 22.5726,
    lng: 88.3639,
    emergencyType: 'flood',
  });
});

test('parseCompactSms rejects invalid prefix or coordinates', () => {
  assert.equal(parseCompactSms('HELLO|id=123456|lat=22.5|lng=88.3').ok, false);
  assert.equal(parseCompactSms('SOS|id=123456|lat=999|lng=88.3').ok, false);
  assert.equal(parseCompactSms('SOS|id=ab|lat=22.5|lng=88.3').ok, false);
});

test('getRequiredServices routes every emergency type accurately', () => {
  assert.deepEqual(
    getRequiredServices({ emergencyType: 'unknown', hasInjuries: false, needsBlood: false }),
    ['police']
  );

  assert.deepEqual(
    new Set(getRequiredServices({ emergencyType: 'medical', hasInjuries: false, needsBlood: false })),
    new Set(['police', 'ambulance', 'hospital'])
  );

  assert.deepEqual(
    new Set(getRequiredServices({ emergencyType: 'accident', hasInjuries: true, needsBlood: true })),
    new Set(['police', 'ambulance', 'hospital', 'blood_bank', 'donor'])
  );

  assert.deepEqual(
    new Set(getRequiredServices({ emergencyType: 'flood', hasInjuries: false, needsBlood: false })),
    new Set(['police', 'rescue_team'])
  );

  assert.deepEqual(
    new Set(getRequiredServices({ emergencyType: 'building_collapse', hasInjuries: true, needsBlood: false })),
    new Set(['police', 'rescue_team', 'ambulance', 'hospital'])
  );

  assert.deepEqual(
    new Set(getRequiredServices({ emergencyType: 'blood_request', hasInjuries: false, needsBlood: false })),
    new Set(['police', 'blood_bank', 'donor'])
  );

  assert.deepEqual(
    new Set(getRequiredServices({ emergencyType: 'fire', hasInjuries: false, needsBlood: false })),
    new Set(['police', 'fire_station', 'ambulance', 'hospital'])
  );
});

test('keywordTriage detects fire in Hinglish, Hindi, and Bengali', () => {
  const hinglish = keywordTriage('aag lagi hai aag jaldi aao');
  assert.equal(hinglish.suggestedType, 'fire');
  assert.equal(hinglish.suggestedSeverity, 'critical');

  const hindi = keywordTriage('बाढ़ आ गई है पानी भर गया');
  assert.equal(hindi.suggestedType, 'flood');
  assert.equal(hindi.language, 'hi');

  const bengali = keywordTriage('বাড়িতে আগুন লেগেছে');
  assert.equal(bengali.suggestedType, 'fire');
  assert.equal(bengali.suggestedSeverity, 'critical');
  assert.equal(bengali.language, 'bn');
});
