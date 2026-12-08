import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn, ChildProcess } from 'node:child_process';
import { createApp } from '../src/app.js';
import { pool } from '../src/database/pool.js';
import { aiPipelineService } from '../src/services/ai/aiPipelineService.js';
import { aiJobQueue } from '../src/services/ai/jobs/jobQueue.js';
import { getAiConfig } from '../src/services/ai/aiConfig.js';
import {
  UserRole,
  FaultCategory,
  AiReviewState,
  AiFeedbackCategory,
  AiAssessmentOutcome,
  RiskLevel,
  VisionAnalysisState,
} from '@streetlight-care/shared';

describe('Phase 6 Real Local ONNX AI Integration, Fallback & Duplicate Tests', () => {
  let server: http.Server;
  let baseUrl: string;
  let aiProc: ChildProcess | null = null;
  const aiPort = 8011;
  const aiSecret = 'phase6-isolated-test-token';
  const aiServiceUrl = `http://127.0.0.1:${aiPort}`;

  // Programmatic clean PNG generator via Python OpenCV in subprocess or valid RGBA PNG buffer builder
  function createSolidOrPatternPng(width: number, height: number, drawMode: 'day' | 'night' | 'blurry', variant = 0): Buffer {
    const raw = Buffer.alloc((width * 4 + 1) * height);
    for (let y = 0; y < height; y++) {
      const rowOffset = y * (width * 4 + 1);
      raw[rowOffset] = 0; // filter None
      for (let x = 0; x < width; x++) {
        const px = rowOffset + 1 + x * 4;
        let r = 200, g = 210, b = 225;
        if (drawMode === 'night') {
          // Dark nighttime gradient + bright lamp hotspot (varied side/angle per variant for distinct dHash)
          const grad = variant % 2 === 0 ? Math.floor((x / width) * 18) : Math.floor(((width - x) / width) * 18);
          r = 12 + grad + ((x + y + variant * 7) % 6);
          g = 14 + grad + ((x * 2 + y + variant * 5) % 6);
          b = 20 + Math.floor((y / height) * 10);
          const cx = Math.floor(width * (0.2 + ((variant * 0.27) % 0.6)));
          const cy = Math.floor(height * (0.22 + ((variant * 0.13) % 0.25)));
          const dx = x - cx;
          const dy = y - cy;
          if (dx * dx + dy * dy <= 256) {
            r = 250; g = 248; b = 220;
          }
          if (Math.abs(x - cx) <= 6 && y >= cy) {
            r = 85; g = 90; b = 96;
          }
        } else if (drawMode === 'blurry') {
          // Completely uniform smooth gradient -> Laplacian variance near 0 (blurry)
          const v = Math.floor(100 + (x / width) * 20);
          r = v; g = v; b = v;
        } else {
          // Daytime pole + textured urban backdrop (sloped sky + blocks vary by variant for distinct dHash)
          const horizon = height * (0.55 + ((variant * 0.11) % 0.25));
          const poleX = Math.floor(width * (0.25 + ((variant * 0.23) % 0.5)));
          const blockX = Math.floor((x * 9) / width);
          const wave = ((blockX + variant * 3) % 2 === 0 ? 22 : -22) * (variant === 0 ? 1 : -1);
          const gradX = variant === 0 ? Math.floor((x / width) * 40) : Math.floor(((width - x) / width) * 40);
          if (y > horizon) {
            r = 55 + Math.max(-15, Math.min(25, wave));
            g = 58 + Math.max(-15, Math.min(25, wave));
            b = 64 + (gradX >> 1);
          } else {
            r = Math.max(120, Math.min(245, 175 + gradX + wave));
            g = Math.max(130, Math.min(248, 188 + gradX + wave));
            b = Math.max(150, Math.min(255, 210 + gradX));
          }
          if (Math.abs(x - poleX) <= 8 && y >= 20 && y <= height - 15) {
            r = 35; g = 38; b = 42;
          }
          if (y >= 20 && y <= 36 && x >= poleX && x <= poleX + 48) {
            r = 245; g = 240; b = 200;
          }
        }
        raw[px] = r;
        raw[px + 1] = g;
        raw[px + 2] = b;
        raw[px + 3] = 255;
      }
    }

    const crcTable = (() => {
      const t = new Uint32Array(256);
      for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        t[i] = c;
      }
      return t;
    })();
    function crc32(buf: Buffer): number {
      let c = 0xffffffff;
      for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
      return (c ^ 0xffffffff) >>> 0;
    }
    function chunk(type: string, data: Buffer): Buffer {
      const out = Buffer.alloc(12 + data.length);
      out.writeUInt32BE(data.length, 0);
      out.write(type, 4, 4, 'ascii');
      data.copy(out, 8);
      const crc = crc32(out.subarray(4, 8 + data.length));
      out.writeUInt32BE(crc, 8 + data.length);
      return out;
    }

    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // RGBA
    const idat = zlib.deflateSync(raw);
    return Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk('IHDR', ihdr),
      chunk('IDAT', idat),
      chunk('IEND', Buffer.alloc(0)),
    ]);
  }

  before(async () => {
    const aiDir = path.resolve(process.cwd(), '../ai-service');
    const pyExe = path.join(aiDir, '.venv', 'Scripts', 'python.exe');

    aiProc = spawn(pyExe, ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', String(aiPort)], {
      cwd: aiDir,
      env: {
        ...process.env,
        AI_SERVICE_HOST: '127.0.0.1',
        AI_SERVICE_PORT: String(aiPort),
        AI_SERVICE_SHARED_SECRET: aiSecret,
      },
      stdio: 'ignore',
    });

    // Wait up to 20s for Python ONNX AI service readiness
    let aiReady = false;
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 500));
      try {
        const res = await fetch(`${aiServiceUrl}/health`);
        if (res.ok) {
          const j = (await res.json()) as any;
          if (j.models_loaded) {
            aiReady = true;
            break;
          }
        }
      } catch {}
    }
    assert.ok(aiReady, 'Local Python ONNX AI service must start cleanly for Phase 6 integration tests');

    const app = createApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
    if (aiProc) {
      aiProc.kill();
      aiProc = null;
    }
  });

  function getAuthCookie(res: Response): string | null {
    const c = res.headers.get('set-cookie');
    if (!c) return null;
    const m = c.match(/authToken=([^;]+)/);
    return m ? m[1] : null;
  }

  function buildMultipart(fields: Record<string, string>, fileBuf: Buffer, filename: string) {
    const boundary = `----Phase6Boundary${crypto.randomBytes(10).toString('hex')}`;
    const chunks: Buffer[] = [];
    for (const [k, v] of Object.entries(fields)) {
      chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
    }
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="${filename}"\r\nContent-Type: image/png\r\n\r\n`));
    chunks.push(fileBuf);
    chunks.push(Buffer.from(`\r\n--${boundary}--\r\n`));
    return { body: Buffer.concat(chunks), contentType: `multipart/form-data; boundary=${boundary}` };
  }

  async function registerUser(prefix: string, role: 'RESIDENT' | 'ADMIN' = 'RESIDENT') {
    const email = `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@demo.belagavi.local`;
    const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: `${prefix} Tester`, email, password: 'Password123!' }),
    });
    assert.strictEqual(res.status, 201);
    const cookie = getAuthCookie(res)!;
    const id = ((await res.json()) as any).data.user.id;
    if (role === 'ADMIN') {
      await pool.query('UPDATE users SET role = $1 WHERE id = $2', [UserRole.ADMIN, id]);
    }
    return { id, email, cookie };
  }

  async function stagePng(cookie: string, buf: Buffer, filename: string): Promise<string> {
    const { body, contentType } = buildMultipart(
      { captureSource: 'WEB_UPLOAD', latitude: '15.8050', longitude: '74.4770', gpsAccuracyMeters: '6.0' },
      buf,
      filename
    );
    const res = await fetch(`${baseUrl}/api/v1/evidence`, {
      method: 'POST',
      headers: { Cookie: `authToken=${cookie}`, 'Content-Type': contentType },
      body,
    });
    assert.strictEqual(res.status, 201);
    return ((await res.json()) as any).data.evidence.id;
  }

  function realLocalOverride(urlOverride = aiServiceUrl, timeoutMs = 15000) {
    return {
      ...getAiConfig(),
      providerMode: 'REAL_LOCAL' as const,
      visionProvider: 'real_local' as const,
      visionModel: 'MobileNetV3-Small + SSDLite320-MobileNetV3-Large + OpenCV',
      aiServiceUrl: urlOverride,
      aiServiceToken: aiSecret,
      timeoutMs,
    };
  }

  it('1. Real local ONNX inference, blurry/night handling, unsupported class honesty & Admin feedback/analytics', async () => {
    const resident = await registerUser('res_p6_real');
    const admin = await registerUser('admin_p6_real', 'ADMIN');

    // A. Daytime pole scene + unsupported category (EXPOSED_WIRING)
    const dayPng = createSolidOrPatternPng(360, 360, 'day');
    const evDay = await stagePng(resident.cookie, dayPng, 'day_pole.png');
    const repDayRes = await fetch(`${baseUrl}/api/v1/reports`, {
      method: 'POST',
      headers: { Cookie: `authToken=${resident.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        evidenceId: evDay,
        category: FaultCategory.EXPOSED_WIRING,
        description: 'Open junction cables near base of streetlight pole',
      }),
    });
    assert.strictEqual(repDayRes.status, 201);
    const repDayId = ((await repDayRes.json()) as any).data.report.id;

    const job1 = await aiJobQueue.enqueueJob(repDayId);
    const realAnalysis = await aiPipelineService.processReport(repDayId, job1.id, realLocalOverride());

    assert.strictEqual(realAnalysis.providerName, 'real-local-onnx-cv-v1');
    assert.strictEqual(realAnalysis.isMockBaseline, false);
    assert.strictEqual(realAnalysis.predictedClass, 'UNSUPPORTED_CLASS');
    assert.strictEqual(realAnalysis.assessmentOutcome, AiAssessmentOutcome.POSSIBLE_VISIBLE_HAZARD);
    assert.ok((realAnalysis.processingDurationMs ?? -1) >= 0);

    // B. Blurry image -> BLURRY flagged cleanly, does NOT fabricate fake high confidence
    const blurPng = createSolidOrPatternPng(360, 360, 'blurry');
    const evBlur = await stagePng(resident.cookie, blurPng, 'blur.png');
    const repBlurRes = await fetch(`${baseUrl}/api/v1/reports`, {
      method: 'POST',
      headers: { Cookie: `authToken=${resident.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        evidenceId: evBlur,
        category: FaultCategory.OUTAGE,
        description: 'Blurry nighttime street outage submission',
      }),
    });
    const repBlurId = ((await repBlurRes.json()) as any).data.report.id;
    const blurAnalysis = await aiPipelineService.processReport(repBlurId, undefined, realLocalOverride());
    assert.strictEqual((blurAnalysis.qualityMetrics as any).blurLevel, 'BLURRY');
    assert.strictEqual((blurAnalysis.qualityMetrics as any).additionalEvidenceRecommended, true);

    // C. Legitimate dark nighttime street photo -> DARK_NIGHT preserved (not falsely rejected)
    const nightPng = createSolidOrPatternPng(360, 360, 'night');
    const evNight = await stagePng(resident.cookie, nightPng, 'night.png');
    const repNightRes = await fetch(`${baseUrl}/api/v1/reports`, {
      method: 'POST',
      headers: { Cookie: `authToken=${resident.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        evidenceId: evNight,
        category: FaultCategory.OUTAGE,
        description: 'Nighttime streetlight fixture check near Macche cross',
      }),
    });
    const repNightId = ((await repNightRes.json()) as any).data.report.id;
    const nightAnalysis = await aiPipelineService.processReport(repNightId, undefined, realLocalOverride());
    assert.strictEqual((nightAnalysis.qualityMetrics as any).brightnessLevel, 'DARK_NIGHT');
    assert.strictEqual((nightAnalysis.qualityMetrics as any).isLegitimateNightScene, true);
    assert.strictEqual((nightAnalysis.qualityMetrics as any).suitableForAnalysis, true);

    // D. Admin records AI review override/feedback -> persists in ai_feedback_history & analytics
    const revRes = await fetch(`${baseUrl}/api/v1/admin/reports/${repDayId}/ai-analysis/review`, {
      method: 'POST',
      headers: { Cookie: `authToken=${admin.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reviewState: AiReviewState.CONFIRMED,
        feedbackCategory: AiFeedbackCategory.INCORRECT_CATEGORY,
        correctedCategory: FaultCategory.POLE_DAMAGE,
        overridePrediction: true,
        remarks: 'Verified physically damaged junction casing on pole',
      }),
    });
    assert.strictEqual(revRes.status, 200);
    const revJson = ((await revRes.json()) as any).data.analysis;
    assert.strictEqual(revJson.feedbackCategory, AiFeedbackCategory.INCORRECT_CATEGORY);
    assert.strictEqual(revJson.correctedFaultCategory, FaultCategory.POLE_DAMAGE);

    // Analytics & de-identified export
    const analyticsRes = await fetch(`${baseUrl}/api/v1/admin/ai/analytics`, {
      headers: { Cookie: `authToken=${admin.cookie}` },
    });
    assert.strictEqual(analyticsRes.status, 200);
    const analyticsData = ((await analyticsRes.json()) as any).data.analytics;
    assert.ok(analyticsData.realInferenceCount >= 3);
    assert.ok(analyticsData.adminCorrectionCount >= 1);

    const exportRes = await fetch(`${baseUrl}/api/v1/admin/ai/feedback-export`, {
      headers: { Cookie: `authToken=${admin.cookie}` },
    });
    assert.strictEqual(exportRes.status, 200);
    const exportJson = ((await exportRes.json()) as any).data;
    assert.strictEqual(exportJson.deidentified, true);
    assert.ok(exportJson.count >= 3);
    // Resident blocked from AI admin endpoints (403)
    const unauthAnalytics = await fetch(`${baseUrl}/api/v1/admin/ai/analytics`, {
      headers: { Cookie: `authToken=${resident.cookie}` },
    });
    assert.strictEqual(unauthAnalytics.status, 403);
  });

  it('2. AI offline fallback never fakes predictions & Asset-aware duplicate detection distinguishes repeated pole faults', async () => {
    const resident = await registerUser('res_p6_fallback');
    const admin = await registerUser('admin_p6_fallback', 'ADMIN');

    // Create a clean streetlight pole
    const poleCode = `SL-P6-${Math.floor(1000 + Math.random() * 8999)}`;
    const poleRes = await fetch(`${baseUrl}/api/v1/streetlights`, {
      method: 'POST',
      headers: { Cookie: `authToken=${admin.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        poleNumber: poleCode,
        locality: 'Macche',
        wardNumber: 52,
        latitude: 15.8051,
        longitude: 74.4771,
        coordinateSource: 'SYNTHETIC_PILOT_SURVEY',
      }),
    });
    assert.strictEqual(poleRes.status, 201);
    const streetlightId = ((await poleRes.json()) as any).data.streetlight.id;

    // 1. Report A submitted & analyzed while AI endpoint is pointing at an offline closed port (8099)
    const img1 = createSolidOrPatternPng(372, 372, 'day', 1);
    const ev1 = await stagePng(resident.cookie, img1, 'pole_a.png');
    const rep1Res = await fetch(`${baseUrl}/api/v1/reports`, {
      method: 'POST',
      headers: { Cookie: `authToken=${resident.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        evidenceId: ev1,
        streetlightId,
        category: FaultCategory.OUTAGE,
        description: 'Complaint still succeeds even if AI service is completely offline',
      }),
    });
    assert.strictEqual(rep1Res.status, 201);
    const rep1Id = ((await rep1Res.json()) as any).data.report.id;

    const offlineAnalysis = await aiPipelineService.processReport(
      rep1Id,
      undefined,
      realLocalOverride('http://127.0.0.1:8099', 1500)
    );
    assert.strictEqual(offlineAnalysis.visualFindings.state, VisionAnalysisState.UNAVAILABLE);
    assert.strictEqual(offlineAnalysis.analysisStatus, 'UNAVAILABLE');
    assert.strictEqual(offlineAnalysis.assessmentOutcome, AiAssessmentOutcome.ANALYSIS_UNAVAILABLE);
    assert.strictEqual(offlineAnalysis.isMockBaseline, false);

    // Retry while local AI service IS live -> cleanly transitions to COMPLETED real inference
    const recoveredAnalysis = await aiPipelineService.processReport(rep1Id, undefined, realLocalOverride());
    assert.strictEqual(recoveredAnalysis.analysisStatus, 'COMPLETED');
    assert.strictEqual(recoveredAnalysis.providerName, 'real-local-onnx-cv-v1');

    // 2. Report B on SAME streetlightId with DISTINCT visual photo -> NOT flagged as high duplicate reuse
    const img2 = createSolidOrPatternPng(384, 384, 'night', 2);
    const ev2 = await stagePng(resident.cookie, img2, 'pole_b_distinct.png');
    const rep2Res = await fetch(`${baseUrl}/api/v1/reports`, {
      method: 'POST',
      headers: { Cookie: `authToken=${resident.cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        evidenceId: ev2,
        streetlightId,
        category: FaultCategory.POLE_DAMAGE,
        description: 'Distinct fresh night photo on same registered streetlight pole',
      }),
    });
    const rep2Id = ((await rep2Res.json()) as any).data.report.id;
    const distinctAssetAnalysis = await aiPipelineService.processReport(rep2Id, undefined, realLocalOverride());
    assert.strictEqual(distinctAssetAnalysis.duplicateFindings.exactMatchFound, false);
    assert.strictEqual(distinctAssetAnalysis.duplicateFindings.matchingAssetPoleNumber, poleCode);
    assert.strictEqual(distinctAssetAnalysis.duplicateFindings.likelyRepeatedFaultNotDuplicate, true);
    assert.notStrictEqual(distinctAssetAnalysis.duplicateRisk, RiskLevel.HIGH);
  });
});
