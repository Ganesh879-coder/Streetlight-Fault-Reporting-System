import test from 'node:test';
import assert from 'node:assert';
import {
  CreateReportSchema,
  FaultCategory,
  ReportStatus,
  COMMUNITY_INFO,
  BELAGAVI_CITY_CONFIG,
  isWithinCityBoundary,
  detectBelagaviLocality,
  StreetlightStatus,
  STREETLIGHT_STATUS_META,
  CreateStreetlightSchema,
} from '../src/index.js';

test('COMMUNITY_INFO has correct coordinates for Macche, Belagavi', () => {
  assert.strictEqual(COMMUNITY_INFO.NAME, 'Macche, Belagavi');
  assert.strictEqual(COMMUNITY_INFO.DEFAULT_LATITUDE, 15.8617);
  assert.strictEqual(COMMUNITY_INFO.DEFAULT_LONGITUDE, 74.4578);
});

test('BELAGAVI_CITY_CONFIG covers full Belagavi City and includes Macche', () => {
  assert.strictEqual(BELAGAVI_CITY_CONFIG.name, 'Belagavi');
  assert.strictEqual(BELAGAVI_CITY_CONFIG.centerLatitude, 15.8569);
  assert.strictEqual(BELAGAVI_CITY_CONFIG.centerLongitude, 74.5114);
  const maccheLocality = BELAGAVI_CITY_CONFIG.localities.find((l) => l.id === 'macche');
  assert(maccheLocality, 'Macche must be included as a locality in Belagavi');
  assert.strictEqual(maccheLocality.isStudyArea, true);
});

test('isWithinCityBoundary validates citywide coordinates correctly', () => {
  // Belagavi City Center (Chennamma Circle)
  const centerCheck = isWithinCityBoundary(15.8569, 74.5114);
  assert.strictEqual(centerCheck.isInside, true);
  assert(centerCheck.distanceKm < 0.5);

  // Macche locality
  const maccheCheck = isWithinCityBoundary(15.8617, 74.4578);
  assert.strictEqual(maccheCheck.isInside, true);

  // Tilakwadi locality
  const tilakwadiCheck = isWithinCityBoundary(15.8425, 74.5085);
  assert.strictEqual(tilakwadiCheck.isInside, true);

  // Outside jurisdiction (Dharwad / Khanapur)
  const outsideCheck = isWithinCityBoundary(15.4589, 75.0078);
  assert.strictEqual(outsideCheck.isInside, false);
});

test('detectBelagaviLocality returns correct locality labels', () => {
  const maccheLoc = detectBelagaviLocality(15.8617, 74.4578);
  assert.strictEqual(maccheLoc, 'Macche, Belagavi');

  const tilakwadiLoc = detectBelagaviLocality(15.8425, 74.5085);
  assert.strictEqual(tilakwadiLoc, 'Tilakwadi, Belagavi');
});

test('CreateReportSchema validates valid report input', () => {
  const validInput = {
    category: FaultCategory.OUTAGE,
    description: 'Streetlight pole #42 on Main Market road is completely off.',
    latitude: 15.8617,
    longitude: 74.4578,
    gpsAccuracyMeters: 4.5,
  };

  const result = CreateReportSchema.safeParse(validInput);
  assert.strictEqual(result.success, true);
});

test('CreateReportSchema rejects invalid coordinates or too short description', () => {
  const invalidInput = {
    category: FaultCategory.OUTAGE,
    description: 'Bad', // too short
    latitude: 95.0, // invalid lat
    longitude: 74.4578,
  };

  const result = CreateReportSchema.safeParse(invalidInput);
  assert.strictEqual(result.success, false);
});

test('StreetlightStatus and metadata map to required colors and labels', () => {
  assert.strictEqual(STREETLIGHT_STATUS_META[StreetlightStatus.FAULT_REPORTED].color, 'red');
  assert.strictEqual(STREETLIGHT_STATUS_META[StreetlightStatus.FAULT_REPORTED].hexColor, '#ef4444');
  assert.strictEqual(STREETLIGHT_STATUS_META[StreetlightStatus.PENDING].color, 'yellow');
  assert.strictEqual(STREETLIGHT_STATUS_META[StreetlightStatus.PENDING].hexColor, '#f59e0b');
  assert.strictEqual(STREETLIGHT_STATUS_META[StreetlightStatus.IN_PROGRESS].color, 'blue');
  assert.strictEqual(STREETLIGHT_STATUS_META[StreetlightStatus.IN_PROGRESS].hexColor, '#3b82f6');
  assert.strictEqual(STREETLIGHT_STATUS_META[StreetlightStatus.SOLVED].color, 'green');
  assert.strictEqual(STREETLIGHT_STATUS_META[StreetlightStatus.SOLVED].hexColor, '#10b981');
  assert.strictEqual(STREETLIGHT_STATUS_META[StreetlightStatus.UNKNOWN].color, 'gray');
  assert.strictEqual(STREETLIGHT_STATUS_META[StreetlightStatus.UNKNOWN].hexColor, '#6b7280');
});

test('CreateStreetlightSchema validates streetlight asset creation', () => {
  const validPole = {
    poleNumber: 'SL-BGV-MCH-001',
    locality: 'Macche',
    wardNumber: 52,
    latitude: 15.8617,
    longitude: 74.4578,
  };
  const res = CreateStreetlightSchema.safeParse(validPole);
  assert.strictEqual(res.success, true);
});
