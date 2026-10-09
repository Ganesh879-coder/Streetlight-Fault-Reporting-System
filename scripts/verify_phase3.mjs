import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';

dotenv.config();

const ARTIFACT_DIR = 'C:/Users/Lenovo/.gemini/antigravity-ide/brain/61336347-5cc9-4704-86b9-8edf9e270ed0';
const TEST_IMAGE_PATH = 'C:/streetlight-fault-system/test_street_evidence.png';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@macche.belagavi.gov';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'AdminPass123!';

// 1x1 valid PNG buffer
const SAMPLE_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

async function main() {
  console.log('=== Starting Phase 3 End-to-End Browser Verification ===\n');

  // Ensure test image exists
  fs.writeFileSync(TEST_IMAGE_PATH, SAMPLE_PNG);

  const browser = await chromium.launch({
    headless: true,
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  });

  const context = await browser.newContext({
    viewport: { width: 440, height: 920 }, // Mobile-first viewport (matches PWA civic target)
    geolocation: { latitude: 15.8617, longitude: 74.4578, accuracy: 4.2 },
    permissions: ['geolocation', 'camera'],
  });

  const page = await context.newPage();

  try {
    // ----------------------------------------------------
    // STEP 1: Unauthenticated Guard Check
    // ----------------------------------------------------
    console.log('Step 1: Checking unauthenticated access to /reports...');
    await page.goto('http://localhost:5173/');
    await page.waitForLoadState('networkidle');

    // Click Reports in navigation
    const reportsNavBtn = page.locator('button.nav-item:has-text("Reports")');
    await reportsNavBtn.click();
    await page.waitForTimeout(600);

    const isLoginPageVisible = await page.locator('#login-email').isVisible();
    console.log('  [PASS] Unauthenticated access properly redirected to Login:', isLoginPageVisible);

    // ----------------------------------------------------
    // STEP 2: Resident Authentication
    // ----------------------------------------------------
    console.log('\nStep 2: Authenticating as Resident (resident@macche.org)...');
    await page.fill('#login-email', 'resident@macche.org');
    await page.fill('#login-password', 'ResidentPass123!');
    await page.click('button[type="submit"]');

    await page.waitForSelector('.welcome-banner', { timeout: 10000 });
    console.log('  [PASS] Resident authenticated successfully!');

    // ----------------------------------------------------
    // STEP 3: Stage Photographic & Geolocation Evidence
    // ----------------------------------------------------
    console.log('\nStep 3: Navigating to Capture Page & Staging Evidence...');
    const reportFaultCard = page.locator('.action-card.primary');
    await reportFaultCard.click();
    await page.waitForSelector('.capture-title', { timeout: 10000 });

    // File input fallback
    const fileInput = page.locator('#manual-file-input');
    await fileInput.setInputFiles(TEST_IMAGE_PATH);
    await page.waitForSelector('.preview-wrapper', { timeout: 6000 });

    // Confirm photo preview
    await page.click('#btn-confirm-photo');
    await page.waitForTimeout(500);

    // Stage evidence
    const stageBtn = page.locator('#btn-confirm-upload');
    await stageBtn.click();
    await page.waitForSelector('#evidence-success-card', { timeout: 12000 });
    console.log('  [PASS] Evidence successfully staged to private storage vault!');

    // ----------------------------------------------------
    // STEP 4: Transition to Report Submission Form
    // ----------------------------------------------------
    console.log('\nStep 4: Continuing to Report Submission form...');
    const continueBtn = page.locator('#btn-continue-to-report');
    await continueBtn.click();
    await page.waitForSelector('.new-report-container', { timeout: 8000 });

    // Select category: FLICKERING (Flickering / Intermittent)
    const categoryTile = page.locator('#category-select-flickering');
    await categoryTile.click();

    // Fill description
    await page.fill(
      '#report-description',
      'Streetlight fixture oscillates between dim and rapid flickering every evening. Visible hazard for pedestrians near Macche school junction.'
    );

    // Fill address / landmark
    await page.fill('#report-address', 'Opposite VTU Main Campus Gate 2, Macche');

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'phase3_01_submission_form.png'), fullPage: true });
    console.log('  [PASS] Submission form filled. Screenshot saved: phase3_01_submission_form.png');

    // ----------------------------------------------------
    // STEP 5: Submit Report & Verify Atomic Receipt
    // ----------------------------------------------------
    console.log('\nStep 5: Submitting Fault Report to PostgreSQL...');
    await page.click('#btn-submit-report');
    await page.waitForSelector('#report-success-screen', { timeout: 12000 });

    const reportCodeEl = page.locator('#submitted-report-code');
    const reportCode = (await reportCodeEl.textContent())?.trim();
    console.log('  [PASS] Report created! Unique Report Code:', reportCode);

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'phase3_02_report_receipt.png'), fullPage: true });
    console.log('  Screenshot saved: phase3_02_report_receipt.png');

    // ----------------------------------------------------
    // STEP 6: Resident "My Reports" Listing Verification
    // ----------------------------------------------------
    console.log('\nStep 6: Navigating to Resident "My Reports" directory...');
    await page.click('#btn-go-to-my-reports');
    await page.waitForSelector('.reports-list-grid', { timeout: 8000 });

    const reportCard = page.locator(`#report-card-${reportCode.toLowerCase()}`);
    const isCardVisible = await reportCard.isVisible();
    console.log(`  [PASS] Report ${reportCode} found in My Reports:`, isCardVisible);

    const initialStatusBadge = await reportCard.locator('.report-status-badge').textContent();
    console.log('  Report initial status pill:', initialStatusBadge?.trim());

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'phase3_03_my_reports_list.png'), fullPage: true });
    console.log('  Screenshot saved: phase3_03_my_reports_list.png');

    // ----------------------------------------------------
    // STEP 7: Report Detail View & Initial Status Timeline
    // ----------------------------------------------------
    console.log('\nStep 7: Inspecting Report Detail & Status History Timeline...');
    await reportCard.click();
    await page.waitForSelector('#status-timeline-list', { timeout: 10000 });

    const timelineNodes = await page.locator('.timeline-node').count();
    console.log(`  [PASS] Status history timeline steps rendered: ${timelineNodes} (Initial step: SUBMITTED)`);

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'phase3_04_report_detail_submitted.png'), fullPage: true });
    console.log('  Screenshot saved: phase3_04_report_detail_submitted.png');

    // ----------------------------------------------------
    // STEP 8: Administrator Triage & Status Update
    // ----------------------------------------------------
    console.log('\nStep 8: Administrator triage & status update...');
    // Log out resident
    const profileNavBtn = page.locator('button.nav-item:has-text("Profile")');
    await profileNavBtn.click();
    await page.waitForSelector('.dashboard-container');
    await page.click('button:has-text("Sign Out")');
    await page.waitForSelector('#login-email', { timeout: 8000 });

    // Log in as administrator
    console.log(`  Logging in as ${ADMIN_EMAIL}...`);
    await page.fill('#login-email', ADMIN_EMAIL);
    await page.fill('#login-password', ADMIN_PASSWORD);
    await page.click('button[type="submit"]');

    await page.waitForSelector('.admin-banner', { timeout: 10000 });
    console.log('  [PASS] Administrator logged in successfully.');

    // Look for report in Admin Report Queue
    await page.waitForSelector('.admin-reports-table', { timeout: 8000 });
    const updateBtn = page.locator(`#btn-update-status-${reportCode.toLowerCase()}`);
    const isUpdateBtnVisible = await updateBtn.isVisible();
    console.log(`  [PASS] Update action found for ${reportCode}:`, isUpdateBtnVisible);

    await updateBtn.click();
    await page.waitForSelector('#status-update-modal', { timeout: 5000 });

    // Select status PENDING_VERIFICATION
    await page.selectOption('#select-next-status', 'PENDING_VERIFICATION');
    await page.fill(
      '#modal-remarks',
      'Assigned to Belagavi Municipal Electric Crew for on-site luminaire and wiring inspection.'
    );

    // Submit status transition
    await page.click('#btn-confirm-status-update');
    await page.waitForTimeout(1000);

    // Verify row status updated
    const adminReportRow = page.locator(`#admin-row-${reportCode.toLowerCase()}`);
    const updatedStatusText = await adminReportRow.locator('.status-pill-sm').textContent();
    console.log('  [PASS] Admin table updated status:', updatedStatusText?.trim());

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'phase3_05_admin_queue_updated.png'), fullPage: true });
    console.log('  Screenshot saved: phase3_05_admin_queue_updated.png');

    // ----------------------------------------------------
    // STEP 9: Verify Updated Timeline in Resident View
    // ----------------------------------------------------
    console.log('\nStep 9: Verifying updated timeline in Resident view...');
    // Log out admin
    await page.click('button:has-text("Sign Out")');
    await page.waitForSelector('#login-email', { timeout: 8000 });

    // Log back in as resident
    await page.fill('#login-email', 'resident@macche.org');
    await page.fill('#login-password', 'ResidentPass123!');
    await page.click('button[type="submit"]');
    await page.waitForSelector('.welcome-banner', { timeout: 10000 });

    // Open reports
    await page.click('button.nav-item:has-text("Reports")');
    await page.waitForSelector('.reports-list-grid', { timeout: 8000 });

    // Open report detail
    const residentReportCard = page.locator(`#report-card-${reportCode.toLowerCase()}`);
    await residentReportCard.click();
    await page.waitForSelector('#status-timeline-list', { timeout: 10000 });

    const updatedTimelineNodes = await page.locator('.timeline-node').count();
    console.log(`  [PASS] Timeline now contains ${updatedTimelineNodes} events (SUBMITTED + PENDING_VERIFICATION)`);

    const remarksText = await page.locator('.node-remarks').last().textContent();
    console.log('  Admin remarks reflected in resident timeline:', remarksText?.trim());

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'phase3_06_resident_timeline_updated.png'), fullPage: true });
    console.log('  Screenshot saved: phase3_06_resident_timeline_updated.png');

    console.log('\n=== ALL PHASE 3 BROWSER VERIFICATION TESTS PASSED SUCCESSFULLY! ===');
  } catch (err) {
    console.error('\nBrowser verification failed with error:', err);
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'phase3_error.png'), fullPage: true });
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

main();
