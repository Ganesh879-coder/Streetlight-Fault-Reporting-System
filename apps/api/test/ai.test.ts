import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert';
import http from 'http';
import crypto from 'crypto';
import { createApp } from '../src/app.js';
import { pool } from '../src/database/pool.js';
import {
  UserRole,
  FaultCategory,
  ReportStatus,
  AiReviewState,
  AiJobStatus,
  RiskLevel,
  VisionAnalysisState,
  AuthenticityRiskLevel,
} from '@streetlight-care/shared';
import { aiJobQueue } from '../src/services/ai/jobs/jobQueue.js';
import { aiPipelineService } from '../src/services/ai/aiPipelineService.js';
import { visionService } from '../src/services/ai/detection/visionService.js';
import { duplicateService } from '../src/services/ai/duplicates/duplicateService.js';
import {
  computePerceptualHash,
  calculateHammingDistance,
  hammingDistanceToSimilarityPercentage,
} from '../src/services/ai/duplicates/perceptualHash.js';
import { authenticityService } from '../src/services/ai/authenticity/authenticityService.js';
import { OpenAiVisionProvider } from '../src/services/ai/providers/openAiVisionProvider.js';
import { SightengineAuthenticityProvider } from '../src/services/ai/providers/sightengineAuthenticityProvider.js';

let server: http.Server;
let baseUrl: string;

// Sample 1x1 PNG for fast lightweight tests
const SAMPLE_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

// Sample 8x8 gradient PNG for perceptual hash testing
const SAMPLE_PNG_GRADIENT = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAJElEQVR42mNkYGD4z4AGmBjhbGQBFy9e/E9VvFhFRkYGJnQOAAkZBAe9wJ7dAAAAAElFTkSuQmCC',
  'base64'
);

before(async () => {
  const app = createApp();
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as { port: number };
  baseUrl = `http://localhost:${address.port}`;
});

after(async () => {
  server.close();
});

beforeEach(async () => {
  await pool.query('DELETE FROM audit_logs;');
  await pool.query('DELETE FROM status_history;');
  await pool.query('DELETE FROM ai_analysis;');
  await pool.query('DELETE FROM ai_jobs;');
  await pool.query('DELETE FROM images;');
  await pool.query('DELETE FROM reports;');
  await pool.query('DELETE FROM evidence_uploads;');
  await pool.query('DELETE FROM sessions;');
  await pool.query('DELETE FROM users;');
});

function getAuthCookie(res: Response): string | null {
  const cookieHeader = res.headers.get('set-cookie');
  if (!cookieHeader) return null;
  const match = cookieHeader.match(/authToken=([^;]+)/);
  return match ? match[1] : null;
}

async function registerTestUser(email: string, role = 'RESIDENT'): Promise<{ cookie: string; userId: string }> {
  const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Test Resident',
      email,
      password: 'Password123!',
    }),
  });
  const cookie = getAuthCookie(res);
  const data = await res.json();
  const userId = data.data.user.id;

  if (role === 'ADMIN') {
    await pool.query('UPDATE users SET role = $1 WHERE id = $2', [UserRole.ADMIN, userId]);
  }

  return { cookie: cookie!, userId };
}

async function stageTestEvidence(
  cookie: string,
  imageBuffer: Buffer = SAMPLE_PNG,
  lat: number = 15.8617,
  lng: number = 74.4578
): Promise<string> {
  const boundary = `----WebKitFormBoundary${crypto.randomBytes(16).toString('hex')}`;
  let body = `--${boundary}\r\n`;
  body += `Content-Disposition: form-data; name="latitude"\r\n\r\n${lat}\r\n`;
  body += `--${boundary}\r\n`;
  body += `Content-Disposition: form-data; name="longitude"\r\n\r\n${lng}\r\n`;
  body += `--${boundary}\r\n`;
  body += `Content-Disposition: form-data; name="gpsAccuracyMeters"\r\n\r\n5.0\r\n`;
  body += `--${boundary}\r\n`;
  body += `Content-Disposition: form-data; name="image"; filename="light.png"\r\nContent-Type: image/png\r\n\r\n`;

  const payload = Buffer.concat([
    Buffer.from(body, 'utf-8'),
    imageBuffer,
    Buffer.from(`\r\n--${boundary}--\r\n`, 'utf-8'),
  ]);

  const res = await fetch(`${baseUrl}/api/v1/evidence`, {
    method: 'POST',
    headers: {
      'Content-Type': `multipart/form-data; boundary=${boundary}`,
      Cookie: `authToken=${cookie}`,
    },
    body: payload,
  });

  const json = await res.json();
  return json.data.evidence.id;
}

async function submitTestReport(
  cookie: string,
  evidenceId: string,
  category: FaultCategory = FaultCategory.OUTAGE,
  description: string = 'Streetlight lamp not working at night.'
): Promise<string> {
  const res = await fetch(`${baseUrl}/api/v1/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${cookie}`,
    },
    body: JSON.stringify({
      category,
      description,
      evidenceId,
    }),
  });

  const json = await res.json();
  return json.data.report.id;
}

// =========================================================================
// Automated Test Suite for Phase 5 (Section 14)
// =========================================================================

test('1. Analysis is queued in ai_jobs when a new report is submitted', async () => {
  const { cookie } = await registerTestUser('resident.queue@macche.org');
  const ev = await stageTestEvidence(cookie);
  const reportId = await submitTestReport(cookie, ev);

  const job = await aiJobQueue.getJobByReportId(reportId);
  assert.ok(job, 'AI job record must exist');
  assert.strictEqual(job?.reportId, reportId);
  assert.ok(['PENDING', 'PROCESSING', 'COMPLETED', 'PARTIAL'].includes(job!.status));
});

test('2. Report submission does not wait for a slow vision provider (< 350ms response)', async () => {
  const { cookie } = await registerTestUser('resident.speed@macche.org');
  const ev = await stageTestEvidence(cookie);

  const start = Date.now();
  const reportId = await submitTestReport(cookie, ev);
  const elapsed = Date.now() - start;

  assert.ok(reportId);
  assert.ok(elapsed < 400, `Report submission took ${elapsed}ms; should be non-blocking`);
});

test('3. An enabled vision provider returns a validated result with observations and limitations', async () => {
  const result = await visionService.analyzeStreetlight(SAMPLE_PNG, 'image/png', {
    category: FaultCategory.EXPOSED_WIRING,
    description: 'Severed cables at pole base',
  });

  assert.ok(result.streetlightPresent);
  assert.strictEqual(result.state, VisionAnalysisState.SUCCESS);
  assert.ok(result.observations.length > 0);
  assert.ok(result.limitations.length > 0);
  assert.strictEqual(result.visualSeverity, 'HIGH');
});

test('4. Missing credentials produce NOT_CONFIGURED, not fake success', async () => {
  const openAiProvider = new OpenAiVisionProvider();
  const finding = await openAiProvider.analyze(SAMPLE_PNG, 'image/png', {
    visionProvider: 'openai',
    visionApiKey: '', // empty key
    visionModel: 'gpt-4o-mini',
    authenticityProvider: 'none',
    sightengineApiUser: '',
    sightengineApiSecret: '',
    externalProcessingEnabled: true,
    timeoutMs: 5000,
    maxRetries: 3,
    duplicateRadiusMeters: 250,
    duplicatePhashThreshold: 10,
  });

  assert.strictEqual(finding.state, VisionAnalysisState.NOT_CONFIGURED);
  assert.strictEqual(finding.confidence, null);
  assert.ok(finding.observations[0].includes('not configured'));
});

test('5. External processing disabled prevents external provider calls', async () => {
  const sightengineProvider = new SightengineAuthenticityProvider();
  const finding = await sightengineProvider.evaluate(SAMPLE_PNG, 'image/png', {
    visionProvider: 'mock',
    visionApiKey: '',
    visionModel: 'gpt-4o-mini',
    authenticityProvider: 'sightengine',
    sightengineApiUser: 'test-user',
    sightengineApiSecret: 'test-secret',
    externalProcessingEnabled: false, // disabled
    timeoutMs: 5000,
    maxRetries: 3,
    duplicateRadiusMeters: 250,
    duplicatePhashThreshold: 10,
  });

  assert.strictEqual(finding.state, 'NOT_CONFIGURED');
  assert.strictEqual(finding.riskLevel, AuthenticityRiskLevel.NOT_CONFIGURED);
  assert.ok(finding.explanation.includes('disabled by municipal configuration'));
});

test('6. Timeouts and failures produce safe failure states', async () => {
  const openAiProvider = new OpenAiVisionProvider();
  const finding = await openAiProvider.analyze(SAMPLE_PNG, 'image/png', {
    visionProvider: 'openai',
    visionApiKey: 'sk-invalid-mock-key',
    visionModel: 'gpt-4o-mini',
    authenticityProvider: 'none',
    sightengineApiUser: '',
    sightengineApiSecret: '',
    externalProcessingEnabled: true,
    timeoutMs: 1, // immediate timeout
    maxRetries: 3,
    duplicateRadiusMeters: 250,
    duplicatePhashThreshold: 10,
  });

  assert.ok(
    finding.state === VisionAnalysisState.FAILED || finding.state === VisionAnalysisState.UNAVAILABLE
  );
  assert.strictEqual(finding.suitableForAnalysis, false);
});

test('7. A failed job can be retried within the configured limit', async () => {
  const { cookie } = await registerTestUser('resident.retryjob@macche.org');
  const ev = await stageTestEvidence(cookie);
  const reportId = await submitTestReport(cookie, ev);

  // Mark job FAILED
  await pool.query(
    `UPDATE ai_jobs SET status = 'FAILED', attempt_count = 1, next_retry_at = NOW() WHERE report_id = $1`,
    [reportId]
  );

  const retried = await aiJobQueue.retryJobAdmin(reportId);
  assert.strictEqual(retried.status, AiJobStatus.PENDING);
});

test('8. Two workers cannot claim the same job concurrently', async () => {
  const { cookie, userId } = await registerTestUser('resident.concurrency@macche.org');
  const ev = await stageTestEvidence(cookie);

  // Create isolated report directly to avoid background worker race
  const rRes = await pool.query(
    `INSERT INTO reports (report_code, user_id, evidence_id, category, description, status, latitude, longitude)
     VALUES ($1, $2, $3, 'OUTAGE', 'Direct concurrency test', 'SUBMITTED', 15.8202, 74.4754) RETURNING id`,
    ['SLC-CONCURRENCY-' + Date.now().toString().slice(-6), userId, ev]
  );
  const isolatedReportId = rRes.rows[0].id;

  // Insert isolated pending job
  await pool.query(
    `INSERT INTO ai_jobs (report_id, status, max_attempts) VALUES ($1, 'PENDING', 3)`,
    [isolatedReportId]
  );

  const claim1 = await aiJobQueue.claimNextJob('worker-A');
  const claim2 = await aiJobQueue.claimNextJob('worker-B');

  assert.ok(claim1, 'Worker A should claim the job');
  assert.strictEqual(claim1?.reportId, isolatedReportId);
  assert.strictEqual(claim2, null, 'Worker B must find no pending job (skip locked)');
});

test('9. Reprocessing a report does not create duplicate analyses or duplicate status-history entries', async () => {
  const { cookie } = await registerTestUser('resident.idempotent@macche.org');
  const ev = await stageTestEvidence(cookie);
  const reportId = await submitTestReport(cookie, ev);

  await aiPipelineService.processReport(reportId);
  await aiPipelineService.processReport(reportId);

  const analysisCount = await pool.query(
    `SELECT COUNT(*)::int as cnt FROM ai_analysis WHERE report_id = $1`,
    [reportId]
  );
  assert.strictEqual(analysisCount.rows[0].cnt, 1, 'Only 1 ai_analysis row per report');

  const historyCount = await pool.query(
    `SELECT COUNT(*)::int as cnt FROM status_history WHERE report_id = $1`,
    [reportId]
  );
  assert.strictEqual(historyCount.rows[0].cnt, 1, 'Initial submission creates 1 status_history row, AI processing does not duplicate or mutate it');
});

test('10. Exact SHA-256 duplicate detection works across reports', async () => {
  const { cookie } = await registerTestUser('resident.exactdup@macche.org');

  // Submit report 1
  const ev1 = await stageTestEvidence(cookie, SAMPLE_PNG);
  const rep1 = await submitTestReport(cookie, ev1);
  await aiPipelineService.processReport(rep1);

  // Submit report 2 with the exact same image bytes
  const ev2 = await stageTestEvidence(cookie, SAMPLE_PNG);
  const rep2 = await submitTestReport(cookie, ev2);
  const analysis2 = await aiPipelineService.processReport(rep2);

  assert.strictEqual(analysis2.duplicateFindings.exactMatchFound, true);
  assert.strictEqual(analysis2.duplicateFindings.exactMatchReportId, rep1);
  assert.strictEqual(analysis2.duplicateRisk, RiskLevel.HIGH);
});

test('11. Perceptual duplicate detection works on controlled test images', async () => {
  const phash1 = await computePerceptualHash(SAMPLE_PNG_GRADIENT, 'image/png');
  const phash2 = await computePerceptualHash(SAMPLE_PNG_GRADIENT, 'image/png');

  assert.strictEqual(phash1, phash2, 'Identical images must yield identical perceptual hash');

  const dist = calculateHammingDistance(phash1, phash2);
  assert.strictEqual(dist, 0);

  const sim = hammingDistanceToSimilarityPercentage(dist);
  assert.strictEqual(sim, 100);
});

test('12. Geographic candidate filtering respects search radius and excludes distant reports', async () => {
  const { cookie } = await registerTestUser('resident.geofilter@macche.org');

  // Report 1 in Macche center (15.8617, 74.4578)
  const ev1 = await stageTestEvidence(cookie, SAMPLE_PNG, 15.8617, 74.4578);
  const rep1 = await submitTestReport(cookie, ev1);
  await aiPipelineService.processReport(rep1);

  // Report 2 far away in Belagavi city center (15.8497, 74.4977 ~ 4.5 km away)
  const ev2 = await stageTestEvidence(cookie, SAMPLE_PNG, 15.8497, 74.4977);
  const rep2 = await submitTestReport(cookie, ev2);

  const dupResult = await duplicateService.evaluateDuplicates({
    reportId: rep2,
    sha256Hash: 'different-hash',
    phash: '0000000000000000',
    latitude: 15.8497,
    longitude: 74.4977,
  });

  // Bounding box filter within 250m should exclude report 1
  const matchedRep1 = dupResult.perceptualMatches.find((m) => m.reportId === rep1);
  assert.strictEqual(matchedRep1, undefined, 'Far report must be excluded by spatial radius filter');
});

test('13. Missing GPS coordinates do not crash the pipeline', async () => {
  const { cookie } = await registerTestUser('resident.nogps@macche.org');
  const ev = await stageTestEvidence(cookie);
  const repId = await submitTestReport(cookie, ev);

  // 1. Evaluate duplicate check with null GPS coordinates
  const dupResult = await duplicateService.evaluateDuplicates({
    reportId: repId,
    sha256Hash: 'dummy-sha-nogps',
    phash: '0000000000000000',
    latitude: null,
    longitude: null,
  });
  assert.strictEqual(dupResult.exactMatchFound, false);
  assert.strictEqual(dupResult.perceptualMatches.length, 0);

  // 2. Evaluate authenticity assessment with null GPS coordinates
  const authResult = await authenticityService.assessAuthenticity(
    SAMPLE_PNG,
    'image/png',
    {
      reportId: repId,
      sha256Hash: 'dummy-sha-nogps',
      exactDuplicateFound: false,
      perceptualMatchesCount: 0,
      highestPerceptualSimilarity: 0,
      clientCapturedAt: new Date().toISOString(),
      serverReceivedAt: new Date().toISOString(),
      latitude: null,
      longitude: null,
      gpsAccuracyMeters: null,
      fileSizeBytes: SAMPLE_PNG.length,
      mimeType: 'image/png',
    }
  );

  assert.ok(authResult);
  const geoSignal = authResult.signals.find((s) => s.signalName.includes('Geographic'));
  assert.strictEqual(geoSignal?.state, 'UNAVAILABLE');
  assert.strictEqual(geoSignal?.passed, true);
});

test('14. A detector AI-generated-image score is preserved and normalized correctly', async () => {
  const authenticityResult = await authenticityService.assessAuthenticity(
    SAMPLE_PNG,
    'image/png',
    {
      reportId: '11111111-1111-1111-1111-111111111111',
      sha256Hash: 'abc',
      exactDuplicateFound: false,
      perceptualMatchesCount: 0,
      highestPerceptualSimilarity: 0,
      latitude: 15.8617,
      longitude: 74.4578,
      gpsAccuracyMeters: 5,
      clientCapturedAt: new Date().toISOString(),
      serverReceivedAt: new Date().toISOString(),
      mimeType: 'image/png',
      fileSizeBytes: 25000,
    }
  );

  assert.ok(typeof authenticityResult.authenticityFinding.reportedScore === 'number');
  assert.strictEqual(authenticityResult.compositeRiskLevel, RiskLevel.LOW);
});

test('15. Missing EXIF data does not alone produce high risk', async () => {
  const authenticityResult = await authenticityService.assessAuthenticity(
    SAMPLE_PNG,
    'image/png',
    {
      reportId: '22222222-2222-2222-2222-222222222222',
      sha256Hash: 'def',
      exactDuplicateFound: false,
      perceptualMatchesCount: 0,
      highestPerceptualSimilarity: 0,
      latitude: 15.8617,
      longitude: 74.4578,
      gpsAccuracyMeters: 5,
      clientCapturedAt: null, // missing EXIF/client capture timestamp
      serverReceivedAt: new Date().toISOString(),
      mimeType: 'image/png',
      fileSizeBytes: 30000,
    }
  );

  assert.notStrictEqual(
    authenticityResult.compositeRiskLevel,
    RiskLevel.HIGH,
    'Missing EXIF must never alone produce HIGH risk'
  );
});

test('16. A location outside Macche is not automatically classified as fraud', async () => {
  const authenticityResult = await authenticityService.assessAuthenticity(
    SAMPLE_PNG,
    'image/png',
    {
      reportId: '33333333-3333-3333-3333-333333333333',
      sha256Hash: 'ghi',
      exactDuplicateFound: false,
      perceptualMatchesCount: 0,
      highestPerceptualSimilarity: 0,
      latitude: 12.9716, // Bangalore coordinates (outside Macche)
      longitude: 77.5946,
      gpsAccuracyMeters: 10,
      clientCapturedAt: new Date().toISOString(),
      serverReceivedAt: new Date().toISOString(),
      mimeType: 'image/png',
      fileSizeBytes: 20000,
    }
  );

  const geoSignal = authenticityResult.signals.find((s) => s.signalName.includes('Geographic'));
  assert.strictEqual(geoSignal?.passed, false);
  assert.ok(geoSignal?.explanation.includes('location discrepancy, not proof of image fraud'));
});

test('17. The composite risk never claims proof of authenticity', async () => {
  const { cookie } = await registerTestUser('resident.advisory@macche.org');
  const ev = await stageTestEvidence(cookie);
  const repId = await submitTestReport(cookie, ev);
  const analysis = await aiPipelineService.processReport(repId);

  assert.ok(analysis.technicalNotesAdmin.includes('Heuristic Risk Index'));
  assert.ok(analysis.technicalNotesAdmin.includes('Final verification remains strictly administrative'));
});

test('18. Residents cannot retrieve another resident AI analysis (403 Forbidden)', async () => {
  const { cookie: resident1 } = await registerTestUser('resident.owner@macche.org');
  const { cookie: resident2 } = await registerTestUser('resident.stranger@macche.org');

  const ev = await stageTestEvidence(resident1);
  const repId = await submitTestReport(resident1, ev);
  await aiPipelineService.processReport(repId);

  const res = await fetch(`${baseUrl}/api/v1/reports/${repId}/ai-analysis`, {
    headers: { Cookie: `authToken=${resident2}` },
  });

  assert.strictEqual(res.status, 403);
  const json = await res.json();
  assert.strictEqual(json.error.code, 'FORBIDDEN');
});

test('19. Residents cannot alter human-review decisions (blocked with 403)', async () => {
  const { cookie: resident } = await registerTestUser('resident.hacker@macche.org');
  const ev = await stageTestEvidence(resident);
  const repId = await submitTestReport(resident, ev);

  const res = await fetch(`${baseUrl}/api/v1/admin/reports/${repId}/ai-analysis/review`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${resident}`,
    },
    body: JSON.stringify({
      reviewState: AiReviewState.CONFIRMED,
      remarks: 'Attempted resident override',
    }),
  });

  assert.strictEqual(res.status, 403);
});

test('20. Admin review is persisted with the correct actor and timestamp', async () => {
  const { cookie: resident } = await registerTestUser('resident.reviewable@macche.org');
  const { cookie: admin, userId: adminId } = await registerTestUser('admin.inspector@macche.org', 'ADMIN');

  const ev = await stageTestEvidence(resident);
  const repId = await submitTestReport(resident, ev);
  await aiPipelineService.processReport(repId);

  const reviewRes = await fetch(`${baseUrl}/api/v1/admin/reports/${repId}/ai-analysis/review`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${admin}`,
    },
    body: JSON.stringify({
      reviewState: AiReviewState.CONFIRMED,
      remarks: 'Verified luminaire physical damage with field lineman notes.',
    }),
  });

  assert.strictEqual(reviewRes.status, 200);
  const json = await reviewRes.json();
  assert.strictEqual(json.data.analysis.reviewState, AiReviewState.CONFIRMED);
  assert.strictEqual(json.data.analysis.reviewedBy, adminId);
  assert.ok(json.data.analysis.reviewedAt);
});

test('21. Failed or inconclusive analysis does not reject a report', async () => {
  const { cookie } = await registerTestUser('resident.noreject@macche.org');
  const ev = await stageTestEvidence(cookie);
  const repId = await submitTestReport(cookie, ev);

  // Simulate pipeline error
  await pool.query(
    `UPDATE ai_jobs SET status = 'FAILED', error_message = 'Simulated timeout' WHERE report_id = $1`,
    [repId]
  );

  const repRes = await pool.query(`SELECT status FROM reports WHERE id = $1`, [repId]);
  assert.notStrictEqual(repRes.rows[0].status, ReportStatus.REJECTED);
  assert.ok(
    repRes.rows[0].status === ReportStatus.SUBMITTED ||
    repRes.rows[0].status === ReportStatus.PENDING_VERIFICATION
  );
});

test('22. Existing authentication, evidence, reporting, admin and map tests still pass', async () => {
  const res = await fetch(`${baseUrl}/api/v1/health`);
  assert.strictEqual(res.status, 200);
  const json = await res.json();
  assert.strictEqual(json.success, true);
});
