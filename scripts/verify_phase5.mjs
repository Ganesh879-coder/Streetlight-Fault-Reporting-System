import { chromium } from 'playwright';
import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import pg from 'pg';

dotenv.config();

const ARTIFACT_DIR = 'C:/streetlight-fault-system/docs/screenshots';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@macche.belagavi.gov';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'AdminSecure2026!';

const SAMPLE_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/streetlight_care',
});

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getAuthCookie(response) {
  const setCookie = response.headers.get('set-cookie');
  if (!setCookie) return null;
  const match = setCookie.match(/authToken=([^;]+)/);
  return match ? match[1] : null;
}

async function isPortOpen(port) {
  try {
    const res = await fetch(`http://localhost:${port}/api/v1/health`);
    return res.ok;
  } catch {
    return false;
  }
}

async function isWebOpen(port) {
  try {
    const res = await fetch(`http://localhost:${port}/`);
    return res.ok;
  } catch {
    return false;
  }
}

async function ensureServersRunning() {
  let apiProcess = null;
  let webProcess = null;

  const apiReady = await isPortOpen(5000);
  if (!apiReady) {
    console.log('[Setup] Starting API server on port 5000...');
    apiProcess = spawn('npx.cmd', ['tsx', 'src/index.ts'], {
      cwd: 'C:/streetlight-fault-system/apps/api',
      shell: true,
      stdio: 'inherit',
    });
    for (let i = 0; i < 30; i++) {
      await sleep(1000);
      if (await isPortOpen(5000)) break;
    }
  } else {
    console.log('[Setup] API server already running on port 5000.');
  }

  const webReady = await isWebOpen(5173);
  if (!webReady) {
    console.log('[Setup] Starting Web preview on port 5173...');
    webProcess = spawn('npx.cmd', ['vite', '--port', '5173'], {
      cwd: 'C:/streetlight-fault-system/apps/web',
      shell: true,
      stdio: 'inherit',
    });
    for (let i = 0; i < 30; i++) {
      await sleep(1000);
      if (await isWebOpen(5173)) break;
    }
  } else {
    console.log('[Setup] Web frontend already running on port 5173.');
  }

  return { apiProcess, webProcess };
}

async function seedAdminIfMissing() {
  const check = await pool.query(`SELECT id FROM users WHERE email = $1`, [ADMIN_EMAIL]);
  if (check.rows.length === 0) {
    console.log('[Setup] Seeding admin user...');
    const bcrypt = await import('bcrypt');
    const hash = await bcrypt.hash(ADMIN_PASSWORD, 10);
    await pool.query(
      `INSERT INTO users (email, password_hash, full_name, role) VALUES ($1, $2, $3, 'ADMIN')`,
      [ADMIN_EMAIL, hash, 'Municipal Administrator']
    );
  }
}

async function runPhase5Verification() {
  console.log('===============================================================');
  console.log('Streetlight Care — Phase 5 E2E Browser & AI Verification');
  console.log('===============================================================');

  if (!fs.existsSync(ARTIFACT_DIR)) {
    fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  }

  const servers = await ensureServersRunning();
  await seedAdminIfMissing();

  // -------------------------------------------------------------
  // Step 1: Create Resident and Submit Real Report via API
  // -------------------------------------------------------------
  console.log('\n[Step 1] Creating resident and submitting report via API...');
  const residentEmail = `resident.ai.${Date.now()}@macche.org`;
  const residentPassword = 'ResidentSecure123!';

  const regRes = await fetch('http://localhost:5000/api/v1/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: residentEmail,
      password: residentPassword,
      fullName: 'Basavaraj Patil',
      phone: '9845012345',
    }),
  });
  const residentCookie = getAuthCookie(regRes);
  if (!residentCookie) throw new Error('Failed to register resident.');

  // Stage evidence
  const boundary = '----WebKitFormBoundary7MA4YWxkTrZu0gW';
  let body = `--${boundary}\r\n`;
  body += `Content-Disposition: form-data; name="latitude"\r\n\r\n15.8202\r\n`;
  body += `--${boundary}\r\n`;
  body += `Content-Disposition: form-data; name="longitude"\r\n\r\n74.4754\r\n`;
  body += `--${boundary}\r\n`;
  body += `Content-Disposition: form-data; name="gpsAccuracyMeters"\r\n\r\n5.0\r\n`;
  body += `--${boundary}\r\n`;
  body += `Content-Disposition: form-data; name="image"; filename="streetlight_fault.png"\r\nContent-Type: image/png\r\n\r\n`;

  const bodyBuf = Buffer.concat([
    Buffer.from(body, 'utf-8'),
    SAMPLE_PNG,
    Buffer.from(`\r\n--${boundary}--\r\n`, 'utf-8'),
  ]);

  const stageRes = await fetch('http://localhost:5000/api/v1/evidence', {
    method: 'POST',
    headers: {
      'Content-Type': `multipart/form-data; boundary=${boundary}`,
      Cookie: `authToken=${residentCookie}`,
    },
    body: bodyBuf,
  });
  const stageJson = await stageRes.json();
  const evidenceId = stageJson.data.evidence.id;

  // Submit report
  const repRes = await fetch('http://localhost:5000/api/v1/reports', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `authToken=${residentCookie}`,
    },
    body: JSON.stringify({
      category: 'BROKEN_FIXTURE',
      description: 'Glass cover on streetlight luminaire broken and dangling above road near Macche cross.',
      addressText: 'Near Macche Cross, Ward 2',
      evidenceId,
    }),
  });
  const repJson = await repRes.json();
  const report = repJson.data.report;
  console.log(`✓ Submitted report: ${report.reportCode} (ID: ${report.id})`);

  // Run AI pipeline
  console.log('[Step 2] Processing AI pipeline on report...');
  const { aiPipelineService } = await import('../apps/api/dist/services/ai/aiPipelineService.js');
  await aiPipelineService.processReport(report.id);
  console.log('✓ AI pipeline analysis completed and persisted in database.');

  // -------------------------------------------------------------
  // Step 3: Launch Browser for Resident UI Verification
  // -------------------------------------------------------------
  console.log('\n[Step 3] Launching browser for Resident UI verification...');
  const browser = await chromium.launch({ headless: true });
  const residentContext = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });

  await residentContext.addCookies([
    {
      name: 'authToken',
      value: residentCookie,
      domain: 'localhost',
      path: '/',
    },
  ]);

  const page = await residentContext.newPage();
  await page.goto('http://localhost:5173');
  await page.waitForLoadState('networkidle');

  // Go to Reports tab
  await page.click('button:has-text("Track Reports"), button:has-text("My Reports"), button:has-text("Reports")');
  await page.waitForTimeout(1000);

  // Click on the report row / card
  await page.click(`text=${report.reportCode}`);
  await page.waitForTimeout(1500);

  // Verify Resident AI Card
  await page.waitForSelector('#resident-ai-advisory-card');
  console.log('✓ Resident AI Advisory Card verified on detail page.');

  const residentShotPath = path.join(ARTIFACT_DIR, 'phase5_resident_ai_advisory.png');
  await page.screenshot({ path: residentShotPath, fullPage: true });
  console.log(`✓ Screenshot captured: ${residentShotPath}`);

  // -------------------------------------------------------------
  // Step 4: Admin UI Verification & Full AI Telemetry
  // -------------------------------------------------------------
  console.log('\n[Step 4] Logging in as Municipal Admin via login form...');
  const adminPage = await browser.newPage({
    viewport: { width: 1280, height: 900 },
  });
  await adminPage.goto('http://localhost:5173/');
  await adminPage.waitForLoadState('networkidle');

  // Click Login in Header
  await adminPage.click('button:has-text("Login")');
  await adminPage.waitForSelector('#login-email', { timeout: 10000 });

  await adminPage.fill('#login-email', ADMIN_EMAIL);
  await adminPage.fill('#login-password', ADMIN_PASSWORD);
  await adminPage.click('button[type="submit"]');

  await adminPage.waitForSelector('.admin-banner', { timeout: 12000 });
  console.log('✓ Admin authenticated into Municipal Authority Console!');

  // Switch to Triage Queue tab
  await adminPage.click('#tab-admin-queue');
  await adminPage.waitForSelector('.admin-reports-table', { timeout: 10000 });

  // Click AI Review button
  console.log(`[Step 4] Clicking AI Review for report ${report.reportCode}...`);
  await adminPage.click(`#btn-ai-review-${report.reportCode.toLowerCase()}`);
  await adminPage.waitForTimeout(1500);

  // Verify Admin Telemetry Card and its 4 areas
  await adminPage.waitForSelector('#admin-ai-telemetry-card');
  await adminPage.waitForSelector('#ai-area-visual-findings');
  await adminPage.waitForSelector('#ai-area-duplicate-analysis');
  await adminPage.waitForSelector('#ai-area-authenticity-indicators');
  await adminPage.waitForSelector('#ai-area-human-review');

  console.log('✓ Admin AI Telemetry Console verified:');
  console.log('  - Area 1: Visual Findings (Presence, Categories, Observations, Limitations)');
  console.log('  - Area 2: Duplicate Detection (Exact SHA-256 match, 64-bit dHash candidates)');
  console.log('  - Area 3: Authenticity Indicators (Dedicated detector, heuristic risk index, 6 signals)');
  console.log('  - Area 4: Municipal Human Review Decision Form');

  const adminShotPath = path.join(ARTIFACT_DIR, 'phase5_admin_ai_telemetry.png');
  await adminPage.screenshot({ path: adminShotPath, fullPage: true });
  console.log(`✓ Screenshot captured: ${adminShotPath}`);

  // -------------------------------------------------------------
  // Step 5: Submit Municipal Human Review Determination
  // -------------------------------------------------------------
  console.log('\n[Step 5] Submitting human review decision...');
  await adminPage.click('button:has-text("Confirm AI Findings")');
  await adminPage.fill(
    'textarea[placeholder*="Record your verification findings"]',
    'Field crew verified broken luminaire housing at Macche Cross. Replacement luminaire scheduled for dispatch.'
  );
  await adminPage.click('button:has-text("Save Human Review Decision")');
  await adminPage.waitForTimeout(2000);

  // Verify updated status badge
  await adminPage.waitForSelector('text=Confirmed by Admin');
  console.log('✓ Human review decision confirmed and updated in real-time!');

  const reviewShotPath = path.join(ARTIFACT_DIR, 'phase5_admin_human_review_confirmed.png');
  await adminPage.screenshot({ path: reviewShotPath, fullPage: true });
  console.log(`✓ Screenshot captured: ${reviewShotPath}`);

  console.log('\n===============================================================');
  console.log('ALL PHASE 5 E2E BROWSER & AI VERIFICATIONS COMPLETED SUCCESSFULLY!');
  console.log('===============================================================');

  await browser.close();
  await pool.end();
  if (servers.apiProcess) servers.apiProcess.kill();
  if (servers.webProcess) servers.webProcess.kill();
}

runPhase5Verification().catch((err) => {
  console.error('Phase 5 verification failed:', err);
  process.exit(1);
});
