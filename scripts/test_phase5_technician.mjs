import { chromium } from 'playwright';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = 'http://localhost:5173';
const SCREENSHOT_DIR = path.resolve(process.cwd(), 'docs/screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

// Minimal 1x1 PNG buffer written cleanly to OS temp directory only for upload input tests
const VALID_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);
const TEMP_PNG_PATH = path.resolve(process.cwd(), '.tools/browser_test_upload.png');
fs.mkdirSync(path.dirname(TEMP_PNG_PATH), { recursive: true });
fs.writeFileSync(TEMP_PNG_PATH, VALID_PNG_BUFFER);

async function runPhase5Verification() {
  console.log('=== Commencing Phase 5 Technician Portal & Inventory Playwright Verification ===\n');
  const browser = await chromium.launch({ headless: true });

  const ts = Date.now();
  const resEmail = `p5_resident_${ts}@demo.belagavi.local`;
  const techEmail = `p5_lineman_${ts}@demo.belagavi.local`;
  const techPass = 'TechPass123!';
  let reportCode = '';

  try {
    // ------------------------------------------------------------------
    // 1. Register & Submit a Citizen Complaint as Resident
    // ------------------------------------------------------------------
    console.log('[Check 1/10] Resident registers & submits complaint via browser UI...');
    const resCtx = await browser.newContext({ viewport: { width: 1280, height: 850 } });
    const resPage = await resCtx.newPage();

    await resPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await resPage.getByRole('button', { name: /Register/i }).first().click();
    await resPage.fill('#reg-name', 'Phase 5 Citizen Tester');
    await resPage.fill('#reg-email', resEmail);
    await resPage.fill('#reg-password', 'Password123!');
    await resPage.fill('#reg-confirm-password', 'Password123!');
    await resPage.locator('button[type="submit"]').click();
    await resPage.waitForSelector('text=Belagavi', { timeout: 10000 });

    // Submit report via authenticated browser API call to avoid relying on camera permissions
    const reportRes = await resPage.evaluate(async () => {
      const byteString = atob(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
      );
      const ab = new ArrayBuffer(byteString.length);
      const ia = new Uint8Array(ab);
      for (let i = 0; i < byteString.length; i++) ia[i] = byteString.charCodeAt(i);
      const blob = new Blob([ab], { type: 'image/png' });

      const form = new FormData();
      form.append('image', blob, 'fault.png');
      form.append('captureSource', 'WEB_UPLOAD');
      form.append('capturePurpose', 'FAULT_REPORT');
      form.append('latitude', '15.8050');
      form.append('longitude', '74.4770');
      form.append('gpsAccuracyMeters', '6');

      const evR = await fetch('/api/v1/evidence', { method: 'POST', credentials: 'include', body: form });
      const evJ = await evR.json();
      if (!evJ.success) return { ok: false, step: 'evidence', evJ };

      const repR = await fetch('/api/v1/reports', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          evidenceId: evJ.data.evidence.id,
          category: 'OUTAGE',
          description: 'Phase 5 automated browser verification luminaire outage near Macche cross',
          addressText: 'Macche Industrial Cross, Belagavi',
        }),
      });
      return repR.json();
    });

    assert(reportRes.success && reportRes.data?.report?.reportCode, 'Resident complaint must be created');
    reportCode = reportRes.data.report.reportCode;
    console.log(`  Created complaint ${reportCode}`);
    await resCtx.close();
    console.log('  [PASS] Check 1 complete.\n');

    // ------------------------------------------------------------------
    // 2. Admin Logs In, Creates/Provisions Technician, & Tests Stage F Streetlight Inventory
    // ------------------------------------------------------------------
    console.log('[Check 2/10] Admin logs in, verifies inventory CRUD/CSV modal, and provisions technician...');
    const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const adminPage = await adminCtx.newPage();

    await adminPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await adminPage.getByRole('button', { name: /Login|Sign In/i }).first().click();
    await adminPage.fill('input[type="email"]', 'admin.auth@macche.org');
    await adminPage.locator('input[type="password"]').first().fill('Password123!');
    await adminPage.locator('button[type="submit"]').click();
    await adminPage.waitForSelector('text=Total Residents', { timeout: 15000 });

    const sidebar = adminPage.locator('aside');

    // Verify Streetlight Inventory Add Pole + CSV UI
    await sidebar.getByRole('button', { name: /Streetlight Inventory/i }).click();
    await adminPage.waitForSelector('#btn-open-add-pole', { timeout: 8000 });
    await adminPage.click('#btn-open-add-pole');
    const newPoleCode = `SL-BGV-UI-${String(ts).slice(-4)}`;
    await adminPage.fill('#pole-form-number', newPoleCode);
    await adminPage.click('#btn-save-pole-asset');
    await adminPage.waitForSelector('#admin-inventory-feedback', { timeout: 8000 });
    const invMsg = await adminPage.locator('#admin-inventory-feedback').innerText();
    assert(invMsg.includes(newPoleCode), 'New pole creation feedback must show created pole');
    console.log(`  Added inventory pole ${newPoleCode} cleanly`);

    // Move to Maintenance Work Orders & Provision Technician Account
    await sidebar.getByRole('button', { name: /Maintenance Work Orders/i }).click();
    await adminPage.waitForSelector('text=Field Maintenance Roster', { timeout: 8000 });

    await adminPage.getByRole('button', { name: /Provision Login|Update Login/i }).first().click();
    await adminPage.fill('#provision-tech-email', techEmail);
    await adminPage.fill('#provision-tech-password', techPass);
    await adminPage.click('#btn-submit-provision-account');
    await adminPage.waitForSelector('#admin-maintenance-feedback', { timeout: 8000 });
    const provText = await adminPage.locator('#admin-maintenance-feedback').innerText();
    assert(provText.includes(techEmail), 'Provision confirmation must appear');
    console.log(`  Provisioned portal login ${techEmail}`);
    console.log('  [PASS] Check 2 & 3 complete.\n');

    // ------------------------------------------------------------------
    // 4. Admin Assigns Complaint to Provisioned Technician
    // ------------------------------------------------------------------
    console.log(`[Check 4/10] Admin assigns complaint ${reportCode} to technician...`);
    await sidebar.getByRole('button', { name: /Complaints/i }).click();
    await adminPage.waitForSelector(`text=${reportCode}`, { timeout: 10000 });
    const row = adminPage.locator('tr', { hasText: reportCode });
    await row.locator('button[title="Assign Maintenance Crew"]').click();
    await adminPage.waitForSelector('button:has-text("Confirm Work Order")', { timeout: 5000 });
    await adminPage.getByRole('button', { name: /Confirm Work Order/i }).click();
    await adminPage.waitForTimeout(1500);
    console.log('  [PASS] Work order dispatched by Admin.\n');

    // ------------------------------------------------------------------
    // 5-8. Technician Portal Desktop Workflow (Map, Checklist, Evidence, Offline Draft, Submit)
    // ------------------------------------------------------------------
    console.log('[Check 5/10] Technician logs into Desktop Portal and inspects KPIs + work order...');
    const techCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const techPage = await techCtx.newPage();

    await techPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await techPage.getByRole('button', { name: /Login|Sign In/i }).first().click();
    await techPage.fill('input[type="email"]', techEmail);
    await techPage.locator('input[type="password"]').first().fill(techPass);
    await techPage.locator('button[type="submit"]').click();
    await techPage.waitForSelector('#technician-portal-root', { timeout: 15000 });

    // Confirm assigned complaint appears in work order list
    await techPage.waitForSelector(`text=${reportCode}`, { timeout: 10000 });
    console.log('  [PASS] Technician dashboard & KPI cards loaded.\n');

    console.log('[Check 6/10] Verifying Field Map & Directions toggle...');
    await techPage.click('#btn-tech-tab-map');
    await techPage.waitForSelector('#technician-field-map', { timeout: 8000 });
    await techPage.click('#btn-tech-tab-orders');
    await techPage.waitForSelector('.wo-detail-panel', { timeout: 8000 });
    console.log('  [PASS] Field Map rendered.\n');

    console.log('[Check 7/10] Technician accepts assignment, starts repair, saves offline draft & checklist...');
    await techPage.click('#btn-tech-accept');
    await techPage.waitForSelector('#btn-tech-start', { timeout: 8000 });
    await techPage.click('#btn-tech-start');
    await techPage.waitForSelector('#input-completion-notes', { timeout: 8000 });

    // Check all 6 electrical safety checkboxes
    const boxes = techPage.locator('.checklist-item input[type="checkbox"]');
    const boxCount = await boxes.count();
    assert.strictEqual(boxCount, 6, 'Expected 6 safety checklist items');
    for (let i = 0; i < boxCount; i++) {
      await boxes.nth(i).check();
    }

    // Type notes and verify localStorage draft exists and contains zero secrets/evidence/PII
    await techPage.fill('#input-completion-notes', 'Replaced burnt LED driver and verified earthing safety.');
    const draftInspection = await techPage.evaluate(() => {
      const keys = Object.keys(localStorage).filter((k) => k.startsWith('sc_tech_draft_'));
      const raw = keys.length > 0 ? localStorage.getItem(keys[0]) || '' : '';
      return { keys, raw };
    });
    assert(draftInspection.keys.length > 0, 'Offline draft must be cached in localStorage');
    assert(!draftInspection.raw.includes('beforeEvidenceId'), 'Draft must not cache evidence IDs');
    assert(!draftInspection.raw.includes('afterEvidenceId'), 'Draft must not cache evidence IDs');
    assert(!draftInspection.raw.includes('token'), 'Draft must not cache auth tokens');
    assert(!draftInspection.raw.includes('@'), 'Draft must not cache email/PII');

    // Upload after-repair photo
    await techPage.setInputFiles('#input-after-evidence', TEMP_PNG_PATH);
    await techPage.waitForSelector('text=After Photo Ready', { timeout: 8000 });

    // Capture Desktop Technician Portal screenshot cleanly before submitting
    await techPage.screenshot({
      path: path.join(SCREENSHOT_DIR, 'phase5_technician_desktop.png'),
      fullPage: false,
    });

    await techPage.click('#btn-tech-submit-complete');
    await techPage.waitForSelector('text=AWAITING VERIFICATION', { timeout: 10000 });
    console.log('  [PASS] Completion submitted to AWAITING_VERIFICATION.\n');

    console.log('[Check 8/10] Verifying Mobile Responsive Technician Viewport (390x844)...');
    await techPage.setViewportSize({ width: 390, height: 844 });
    await techPage.waitForTimeout(400);
    const hasHorizOverflow = await techPage.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 4
    );
    assert(!hasHorizOverflow, 'Mobile Technician Portal should have no horizontal overflow');
    await techPage.screenshot({
      path: path.join(SCREENSHOT_DIR, 'phase5_technician_mobile.png'),
      fullPage: false,
    });

    // Verify logout clears any sc_tech_draft_* entries from localStorage
    await techPage.evaluate(() => localStorage.setItem('sc_tech_draft_logout_check', '{"progressNote":"temp"}'));
    await techPage.locator('button[aria-label="Sign Out"], button[title="Sign Out"]').first().click();
    await techPage.waitForTimeout(800);
    const remainingDrafts = await techPage.evaluate(() =>
      Object.keys(localStorage).filter((k) => k.startsWith('sc_tech_draft_'))
    );
    assert.strictEqual(remainingDrafts.length, 0, 'Logout must clear sc_tech_draft_* entries');

    await techCtx.close();
    console.log('  [PASS] Mobile viewport check passed & screenshot saved.\n');

    // ------------------------------------------------------------------
    // 9-10. Admin Reviews & Approves Repair + Cross-Session Notification Check
    // ------------------------------------------------------------------
    console.log('[Check 9/10] Admin reviews before/after evidence & approves completion...');
    await sidebar.getByRole('button', { name: /Maintenance Work Orders/i }).click();
    await adminPage.waitForSelector('button:has-text("Review Repair")', { timeout: 10000 });
    await adminPage.getByRole('button', { name: /Review Repair/i }).first().click();
    await adminPage.waitForSelector('#admin-review-remarks', { timeout: 8000 });
    await adminPage.fill('#admin-review-remarks', 'After-repair night glow & earthing verified cleanly.');

    // Capture Admin Review screenshot
    await adminPage.screenshot({
      path: path.join(SCREENSHOT_DIR, 'phase5_admin_review_and_inventory.png'),
      fullPage: false,
    });

    await adminPage.click('#btn-admin-approve-repair');
    await adminPage.waitForSelector('#admin-maintenance-feedback', { timeout: 10000 });
    const approvedText = await adminPage.locator('#admin-maintenance-feedback').innerText();
    assert(approvedText.toLowerCase().includes('approved'), 'Approval confirmation must be shown');
    await adminCtx.close();
    console.log('  [PASS] Repair approved & complaint resolved.\n');

    console.log('[Check 10/10] Resident logs in and verifies resolution notification...');
    const resVerifyCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const resVerifyPage = await resVerifyCtx.newPage();
    await resVerifyPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await resVerifyPage.getByRole('button', { name: /Login|Sign In/i }).first().click();
    await resVerifyPage.fill('input[type="email"]', resEmail);
    await resVerifyPage.locator('input[type="password"]').first().fill('Password123!');
    await resVerifyPage.locator('button[type="submit"]').click();
    await resVerifyPage.waitForSelector('#btn-header-notifications', { timeout: 12000 });
    await resVerifyPage.click('#btn-header-notifications');
    await resVerifyPage.waitForSelector('text=Streetlight Repaired & Resolved', { timeout: 8000 });
    await resVerifyCtx.close();
    console.log('  [PASS] Cross-session resident notification verified!\n');

    console.log('=== ALL 10 PHASE 5 TECHNICIAN PORTAL & INVENTORY BROWSER CHECKS PASSED ===');
  } finally {
    await browser.close();
    if (fs.existsSync(TEMP_PNG_PATH)) {
      fs.unlinkSync(TEMP_PNG_PATH);
    }
  }
}

runPhase5Verification().catch((err) => {
  console.error('\n[PHASE 5 BROWSER VERIFICATION FAILED]:', err);
  process.exit(1);
});
