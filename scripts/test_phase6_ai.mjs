import { chromium } from 'playwright';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const BASE_URL = 'http://localhost:5173';
const SCREENSHOT_DIR = path.resolve(process.cwd(), 'docs/screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

function makePngBuffer(width, height, mode) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowOff = y * (width * 4 + 1);
    raw[rowOff] = 0;
    for (let x = 0; x < width; x++) {
      const px = rowOff + 1 + x * 4;
      let r = 205, g = 212, b = 225;
      if (mode === 'tiny_blur') {
        const v = Math.floor(95 + (x / width) * 15);
        r = v; g = v; b = v;
      } else {
        if (y > height * 0.65) { r = 60; g = 62; b = 66; }
        if (Math.abs(x - Math.floor(width / 2)) <= 6 && y >= 20 && y <= height - 15) {
          r = 35; g = 38; b = 42;
        }
        if (y >= 20 && y <= 34 && x >= Math.floor(width / 2) && x <= Math.floor(width / 2) + 45) {
          r = 250; g = 245; b = 210;
        }
      }
      raw[px] = r; raw[px + 1] = g; raw[px + 2] = b; raw[px + 3] = 255;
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
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 4, 'ascii');
    data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const TINY_BLUR_PNG = makePngBuffer(110, 110, 'tiny_blur');
const CLEAN_POLE_PNG = makePngBuffer(400, 400, 'pole');
const TEMP_AFTER_PNG = path.resolve(process.cwd(), '.tools/browser_p6_after.png');
fs.mkdirSync(path.dirname(TEMP_AFTER_PNG), { recursive: true });
fs.writeFileSync(TEMP_AFTER_PNG, CLEAN_POLE_PNG);

async function runPhase6Verification() {
  console.log('=== Commencing Phase 6 Real Local ONNX AI Verification (8 E2E checks) ===\n');
  const browser = await chromium.launch({ headless: true });

  const ts = Date.now();
  const resEmail = `p6_resident_${ts}@demo.belagavi.local`;
  const techEmail = `p6_tech_${ts}@demo.belagavi.local`;
  const techPass = 'TechPass123!';
  let reportCode = '';
  let dupReportCode = '';

  try {
    // 1. Resident registration + quality guidance UI check
    console.log('[Check 1/8] Resident registers & tests photo quality guidance on blurry upload...');
    const resCtx = await browser.newContext({ viewport: { width: 1366, height: 860 } });
    const resPage = await resCtx.newPage();

    await resPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await resPage.getByRole('button', { name: /Register/i }).first().click();
    await resPage.fill('#reg-name', 'Phase 6 Citizen Demo');
    await resPage.fill('#reg-email', resEmail);
    await resPage.fill('#reg-password', 'Password123!');
    await resPage.fill('#reg-confirm-password', 'Password123!');
    await resPage.locator('button[type="submit"]').click();
    await resPage.waitForSelector('#btn-dashboard-report-fault', { timeout: 12000 });

    await resPage.click('#btn-dashboard-report-fault');
    await resPage.waitForSelector('#category-select-exposed_wiring', { timeout: 8000 });
    await resPage.click('#category-select-exposed_wiring');
    await resPage.click('button:has-text("Next: Attach Evidence")');
    await resPage.waitForSelector('.upload-dropzone', { timeout: 6000 });

    await resPage.setInputFiles('input[type="file"]', {
      name: 'blurry_lowres.png',
      mimeType: 'image/png',
      buffer: TINY_BLUR_PNG,
    });
    await resPage.waitForSelector('#resident-quality-guidance-banner', { timeout: 10000 });
    const guidanceText = await resPage.locator('#resident-quality-guidance-banner').innerText();
    assert(guidanceText.includes('blurry') || guidanceText.includes('resolution'), 'Expected photo quality guidance warning');
    await resPage.screenshot({
      path: path.join(SCREENSHOT_DIR, 'phase6_resident_quality_guidance.png'),
      fullPage: false,
    });
    console.log('  [PASS] Quality guidance warning rendered without blocking hazard report.\n');

    // 2. Replace with crisp 400x400 image and submit complaint
    console.log('[Check 2/8] Submitting full complaint & duplicate complaint for real local ONNX analysis...');
    await resPage.click('button:has-text("Replace Photo")');
    await resPage.waitForSelector('.upload-dropzone', { timeout: 4000 });
    await resPage.setInputFiles('input[type="file"]', {
      name: 'clean_pole.png',
      mimeType: 'image/png',
      buffer: CLEAN_POLE_PNG,
    });
    await resPage.waitForSelector('.evidence-staged-box', { timeout: 8000 });
    await resPage.click('button:has-text("Next: Pinpoint Location")');
    await resPage.waitForSelector('.pole-select-row', { timeout: 6000 });
    await resPage.click('.pole-select-row >> nth=0');
    await resPage.click('button:has-text("Next: Details & Review")');
    await resPage.waitForSelector('#report-description', { timeout: 6000 });
    await resPage.fill('#report-description', 'Exposed junction conductors on streetlight pole near Macche gate.');
    await resPage.selectOption('#report-locality', 'Macche');
    await resPage.fill('#report-address', 'Macche Main Cross, Belagavi');
    await resPage.click('#btn-submit-report-wizard');
    await resPage.waitForSelector('#submitted-report-code', { timeout: 10000 });
    reportCode = (await resPage.locator('#submitted-report-code').innerText()).trim();
    console.log(`  Submitted primary complaint ${reportCode}`);

    // Submit an exact duplicate image via browser fetch to exercise duplicate risk pipeline
    const dupRes = await resPage.evaluate(async (pngB64) => {
      const bytes = Uint8Array.from(atob(pngB64), (c) => c.charCodeAt(0));
      const form = new FormData();
      form.append('image', new Blob([bytes], { type: 'image/png' }), 'dup_pole.png');
      form.append('latitude', '15.8050');
      form.append('longitude', '74.4770');
      const evR = await fetch('/api/v1/evidence', { method: 'POST', credentials: 'include', body: form });
      const evJ = await evR.json();
      const repR = await fetch('/api/v1/reports', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          evidenceId: evJ.data.evidence.id,
          category: 'EXPOSED_WIRING',
          description: 'Duplicate image test complaint for AI verification dashboard',
          addressText: 'Macche Main Cross, Belagavi',
        }),
      });
      return repR.json();
    }, CLEAN_POLE_PNG.toString('base64'));
    dupReportCode = dupRes.data.report.reportCode;
    console.log(`  Submitted exact-duplicate test complaint ${dupReportCode}`);
    await resCtx.close();
    console.log('  [PASS] Check 2 complete.\n');

    // Wait briefly for in-process AI worker to finish ONNX inference
    await new Promise((r) => setTimeout(r, 2500));

    // 3-5. Admin logs in, opens AI Verification, inspects boxes + feedback, checks AI Analytics
    console.log('[Check 3/8] Admin verifies REAL_LOCAL ONNX engine & AI Triage Queue...');
    const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const adminPage = await adminCtx.newPage();

    await adminPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await adminPage.getByRole('button', { name: /Login|Sign In/i }).first().click();
    await adminPage.fill('input[type="email"]', 'admin.auth@macche.org');
    await adminPage.locator('input[type="password"]').first().fill('Password123!');
    await adminPage.locator('button[type="submit"]').click();
    await adminPage.waitForSelector('text=Total Residents', { timeout: 15000 });

    const sidebar = adminPage.locator('aside');
    await sidebar.getByRole('button', { name: /AI Verification/i }).click();
    await adminPage.waitForSelector('#admin-ai-engine-status-pill', { timeout: 10000 });
    const statusText = await adminPage.locator('#admin-ai-engine-status-pill').innerText();
    assert(statusText.includes('REAL_LOCAL'), `Expected REAL_LOCAL mode pill, got: ${statusText}`);
    await adminPage.waitForTimeout(1000);
    await adminPage.screenshot({
      path: path.join(SCREENSHOT_DIR, 'phase6_ai_triage_queue.png'),
      fullPage: false,
    });
    console.log('  [PASS] AI Verification queue loaded in REAL_LOCAL ONNX mode.\n');

    console.log('[Check 4/8] Admin inspects AI Findings modal, duplicates & saves override feedback...');
    const card = adminPage.locator(`[data-report-code="${dupReportCode}"]`);
    await card.getByRole('button', { name: /Inspect AI Findings/i }).click();
    await adminPage.waitForSelector('#admin-ai-inspect-modal', { timeout: 8000 });
    const modalText = await adminPage.locator('#admin-ai-inspect-modal').innerText();
    assert(modalText.includes('Image Quality Metrics'), 'Quality metrics must be displayed');
    assert(modalText.includes('Exact SHA-256 Match: YES'), `Expected duplicate SHA match signal, got:\n${modalText}`);

    await adminPage.selectOption('#ai-feedback-category', 'INCORRECT_CATEGORY');
    await adminPage.selectOption('#ai-override-category', 'POLE_DAMAGE');
    await adminPage.fill('#ai-review-remarks-input', 'Confirmed duplicate upload and updated visual fault note.');
    await adminPage.click('#btn-save-ai-feedback');
    await adminPage.waitForSelector('#admin-ai-feedback-banner', { timeout: 8000 });
    await adminPage.screenshot({
      path: path.join(SCREENSHOT_DIR, 'phase6_ai_verification_modal.png'),
      fullPage: false,
    });
    await adminPage.locator('#admin-ai-inspect-modal button').first().click();
    console.log('  [PASS] AI findings & administrator feedback verified.\n');

    console.log('[Check 5/8] Verifying Database-Derived AI Analytics Dashboard...');
    await sidebar.getByRole('button', { name: /Analytics & Reports/i }).click();
    await adminPage.waitForSelector('#admin-ai-analytics-panel', { timeout: 8000 });
    await adminPage.waitForSelector('#admin-ai-analytics-panel :text("REAL_LOCAL")', { timeout: 8000 });
    const analyticsText = await adminPage.locator('#admin-ai-analytics-panel').innerText();
    assert(analyticsText.includes('REAL_LOCAL'), 'Analytics table must list REAL_LOCAL model usage');
    await adminPage.screenshot({
      path: path.join(SCREENSHOT_DIR, 'phase6_ai_analytics.png'),
      fullPage: false,
    });
    console.log('  [PASS] AI analytics telemetry verified.\n');

    // 6-8. Complete 3-role dispatch -> technician repair -> admin approval -> resident resolution
    console.log('[Check 6/8] Provisioning technician and assigning primary complaint...');
    await sidebar.getByRole('button', { name: /Maintenance Work Orders/i }).click();
    await adminPage.waitForSelector('text=Field Maintenance Roster', { timeout: 8000 });
    await adminPage.getByRole('button', { name: /Provision Login|Update Login/i }).first().click();
    await adminPage.fill('#provision-tech-email', techEmail);
    await adminPage.fill('#provision-tech-password', techPass);
    await adminPage.click('#btn-submit-provision-account');
    await adminPage.waitForSelector('#admin-maintenance-feedback', { timeout: 8000 });

    await sidebar.getByRole('button', { name: /Complaints/i }).click();
    await adminPage.waitForSelector(`text=${reportCode}`, { timeout: 10000 });
    await adminPage.locator('tr', { hasText: reportCode }).locator('button[title="Assign Maintenance Crew"]').click();
    await adminPage.getByRole('button', { name: /Confirm Work Order/i }).click();
    await adminPage.waitForTimeout(1200);
    console.log('  [PASS] Technician assigned to primary complaint.\n');

    console.log('[Check 7/8] Technician executes repair & submits after-evidence...');
    const techCtx = await browser.newContext({ viewport: { width: 1280, height: 850 } });
    const techPage = await techCtx.newPage();
    await techPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await techPage.getByRole('button', { name: /Login|Sign In/i }).first().click();
    await techPage.fill('input[type="email"]', techEmail);
    await techPage.locator('input[type="password"]').first().fill(techPass);
    await techPage.locator('button[type="submit"]').click();
    await techPage.waitForSelector('#technician-portal-root', { timeout: 15000 });
    await techPage.waitForSelector(`text=${reportCode}`, { timeout: 10000 });

    await techPage.click('#btn-tech-accept');
    await techPage.waitForSelector('#btn-tech-start', { timeout: 8000 });
    await techPage.click('#btn-tech-start');
    await techPage.waitForSelector('#input-completion-notes', { timeout: 8000 });
    const boxes = techPage.locator('.checklist-item input[type="checkbox"]');
    for (let i = 0; i < (await boxes.count()); i++) await boxes.nth(i).check();
    await techPage.fill('#input-completion-notes', 'Phase 6 repair completed and junction box insulated.');
    await techPage.setInputFiles('#input-after-evidence', TEMP_AFTER_PNG);
    await techPage.waitForSelector('text=After Photo Ready', { timeout: 8000 });
    await techPage.click('#btn-tech-submit-complete');
    await techPage.waitForSelector('text=AWAITING VERIFICATION', { timeout: 10000 });
    await techCtx.close();
    console.log('  [PASS] Technician completion submitted.\n');

    console.log('[Check 8/8] Admin approves repair & Resident confirms resolution notification...');
    await sidebar.getByRole('button', { name: /Maintenance Work Orders/i }).click();
    await adminPage.waitForSelector('button:has-text("Review Repair")', { timeout: 10000 });
    await adminPage.getByRole('button', { name: /Review Repair/i }).first().click();
    await adminPage.waitForSelector('#admin-review-remarks', { timeout: 8000 });
    await adminPage.fill('#admin-review-remarks', 'Verified junction repair cleanly.');
    await adminPage.click('#btn-admin-approve-repair');
    await adminPage.waitForSelector('#admin-maintenance-feedback', { timeout: 10000 });
    await adminCtx.close();

    const rVerifyCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const rVerifyPage = await rVerifyCtx.newPage();
    await rVerifyPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await rVerifyPage.getByRole('button', { name: /Login|Sign In/i }).first().click();
    await rVerifyPage.fill('input[type="email"]', resEmail);
    await rVerifyPage.locator('input[type="password"]').first().fill('Password123!');
    await rVerifyPage.locator('button[type="submit"]').click();
    await rVerifyPage.waitForSelector('#btn-header-notifications', { timeout: 12000 });
    await rVerifyPage.click('#btn-header-notifications');
    await rVerifyPage.waitForSelector('text=Streetlight Repaired & Resolved', { timeout: 8000 });
    await rVerifyCtx.close();
    console.log('  [PASS] End-to-end 3-role workflow with REAL_LOCAL AI completed cleanly!\n');

    console.log('=== ALL 8 PHASE 6 REAL AI BROWSER CHECKS PASSED ===');
  } finally {
    await browser.close();
    if (fs.existsSync(TEMP_AFTER_PNG)) fs.unlinkSync(TEMP_AFTER_PNG);
  }
}

runPhase6Verification().catch((err) => {
  console.error('\n[PHASE 6 BROWSER VERIFICATION FAILED]:', err);
  process.exit(1);
});
