import test from 'node:test';
import assert from 'node:assert';
import { CreateReportSchema, FaultCategory, ReportStatus, COMMUNITY_INFO } from '../src/index.js';

test('COMMUNITY_INFO has correct coordinates for Macche, Belagavi', () => {
  assert.strictEqual(COMMUNITY_INFO.NAME, 'Macche, Belagavi');
  assert.strictEqual(COMMUNITY_INFO.DEFAULT_LATITUDE, 15.8617);
  assert.strictEqual(COMMUNITY_INFO.DEFAULT_LONGITUDE, 74.4578);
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
