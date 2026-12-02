import { chromium } from 'playwright';
import assert from 'assert';

async function runResidentPortalVerification() {
  console.log('=== Commencing Comprehensive Resident Portal E2E Verification ===\n');

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();

  try {
    // -------------------------------------------------------------------------
    // Point 1: Register and Authenticate as Resident
    // -------------------------------------------------------------------------
    console.log('[Test 1/8] Registering verified resident account...');
    await page.goto('http://localhost:5173');
    await page.waitForTimeout(1000);

    const testEmail = `resident.${Date.now()}@belagavi.civic.in`;
    const testPassword = 'Password123!';

    // Navigate to register
    await page.click('text=Register');
    await page.waitForSelector('#reg-name', { timeout: 5000 });
    await page.fill('#reg-name', 'Basavaraj Patil');
    await page.fill('#reg-email', testEmail);
    await page.fill('#reg-phone', '9876543210');
    await page.fill('#reg-password', testPassword);
    await page.fill('#reg-confirm-password', testPassword);
    await page.click('button[type="submit"]');

    // Wait for redirect to resident dashboard
    await page.waitForTimeout(2000);
    const navBtn = page.locator('#desktop-nav-resident, button:has-text("Dashboard"), .dashboard-container');
    if (await page.locator('.dashboard-container').count() === 0) {
      const dashBtn = page.getByRole('button', { name: /Dashboard|Resident/i }).first();
      if (await dashBtn.count() > 0) {
        await dashBtn.click();
      }
    }
    await page.waitForSelector('.dashboard-container', { timeout: 15000 });
    console.log('  [PASS] Resident account registered and redirected to Resident Dashboard.\n');

    // -------------------------------------------------------------------------
    // Point 2: Resident Dashboard UI & Live Metrics Verification
    // -------------------------------------------------------------------------
    console.log('[Test 2/8] Verifying Resident Dashboard counters and components...');
    const welcomeName = await page.locator('.welcome-name').innerText();
    assert.strictEqual(welcomeName, 'Basavaraj Patil', 'Welcome banner should display resident name');
    console.log('  Welcome name verified:', welcomeName);

    await page.waitForFunction(() => document.querySelector('#stat-total-submitted')?.innerText !== '—', { timeout: 6000 });

    const totalSub = await page.locator('#stat-total-submitted').innerText();
    const pendingCount = await page.locator('#stat-pending-triage').innerText();
    assert.strictEqual(totalSub, '0', 'Initial total submitted should be 0');
    assert.strictEqual(pendingCount, '0', 'Initial pending triage should be 0');
    console.log('  [PASS] Initial resident counters reflect actual DB count: 0.\n');

    // Screenshot of Resident Dashboard
    await page.screenshot({ path: 'C:/streetlight-fault-system/docs/screenshots/resident_dashboard.png', fullPage: true });
    console.log('  [SAVED] docs/screenshots/resident_dashboard.png\n');

    // -------------------------------------------------------------------------
    // Point 3: Profile and Settings Modal
    // -------------------------------------------------------------------------
    console.log('[Test 3/8] Testing Profile & Settings modal...');
    await page.click('button:has-text("Settings")');
    await page.waitForSelector('.modal-content', { timeout: 4000 });
    const modalTitle = await page.locator('.modal-title').innerText();
    assert.ok(modalTitle.includes('Resident Profile'), 'Profile modal must open');

    // Update phone number
    await page.fill('#profile-phone', '9123456789');
    await page.click('button:has-text("Save Changes")');
    await page.waitForSelector('.alert-box.success', { timeout: 4000 });
    console.log('  [PASS] Profile update saved successfully.');
    await page.click('button[aria-label="Close modal"]');
    await page.waitForTimeout(500);

    // -------------------------------------------------------------------------
    // Point 4: Step-by-Step Fault Reporting Wizard
    // -------------------------------------------------------------------------
    console.log('[Test 4/8] Executing 5-Step Streetlight Fault Wizard...');
    await page.click('#btn-dashboard-report-fault');
    await page.waitForSelector('.wizard-stepper-bar', { timeout: 5000 });

    // Step 1: Select Fault Category (Choose Hazardous EXPOSED_WIRING to verify hazard banner)
    console.log('  Step 1: Selecting Fault Category...');
    await page.click('#category-select-exposed_wiring');
    const hazardBanner = await page.locator('.hazard-warning-banner').isVisible();
    assert.ok(hazardBanner, 'Hazard safety warning banner must be visible for electrical hazards');
    console.log('  [PASS] Electrical hazard safety warning displayed.');
    await page.click('button:has-text("Next: Attach Evidence")');

    // Step 2: Upload evidence photo
    console.log('  Step 2: Uploading photographic evidence...');
    await page.waitForSelector('.upload-dropzone', { timeout: 4000 });

    // 1x1 PNG dummy buffer
    const validPngBuffer = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
      0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
      0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41,
      0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
      0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
      0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
      0x42, 0x60, 0x82,
    ]);

    await page.setInputFiles('input[type="file"]', {
      name: 'broken_light.png',
      mimeType: 'image/png',
      buffer: validPngBuffer,
    });

    await page.waitForSelector('.evidence-staged-box', { timeout: 6000 });
    console.log('  [PASS] Photographic evidence uploaded and staged in private vault.');
    await page.click('button:has-text("Next: Pinpoint Location")');

    // Step 3: Location and Pole Matching
    console.log('  Step 3: Location and Pole Linking...');
    await page.waitForSelector('.mini-map-card', { timeout: 4000 });
    const hasMiniMap = await page.locator('.mini-map-card').isVisible();
    assert.ok(hasMiniMap, 'Mini-map must render for location pinning');

    // Select first nearby pole or unregistered
    const poleRows = await page.locator('.pole-select-row').count();
    console.log('  Available pole options:', poleRows);
    assert.ok(poleRows > 0, 'Should display pole selection options');
    await page.click('.pole-select-row >> nth=0');
    console.log('  [PASS] Streetlight pole selected.');
    await page.click('button:has-text("Next: Details & Review")');

    // Step 4: Describe & Review
    console.log('  Step 4: Providing description and locality...');
    await page.waitForSelector('#report-description', { timeout: 4000 });
    await page.fill(
      '#report-description',
      'Exposed live conductors dangling below pole maintenance flap near pedestrian crossing.'
    );
    await page.selectOption('#report-locality', 'Macche');
    await page.fill('#report-address', 'Near VTU Main Gate, Macche');

    // Review summary card
    const summaryCard = await page.locator('.summary-review-card').isVisible();
    assert.ok(summaryCard, 'Summary review card must be visible before final submission');
    console.log('  [PASS] Details populated and summary card reviewed.');

    // Screenshot of Wizard
    await page.screenshot({ path: 'C:/streetlight-fault-system/docs/screenshots/resident_report_wizard.png', fullPage: true });
    console.log('  [SAVED] docs/screenshots/resident_report_wizard.png\n');

    // Step 5: Final Submission
    console.log('  Step 5: Submitting complaint...');
    await page.click('#btn-submit-report-wizard');

    await page.waitForSelector('#submitted-report-code', { timeout: 8000 });
    const reportCode = await page.locator('#submitted-report-code').innerText();
    console.log('  Generated tracking complaint code:', reportCode);
    assert.ok(reportCode.startsWith('SLC-2026-'), 'Report code must follow SLC-2026-XXXXXX format');
    console.log('  [PASS] Complaint committed to database with tracking ID.\n');

    // Screenshot of Success Screen
    await page.screenshot({ path: 'C:/streetlight-fault-system/docs/screenshots/resident_report_success.png', fullPage: true });
    console.log('  [SAVED] docs/screenshots/resident_report_success.png\n');

    // -------------------------------------------------------------------------
    // Point 5: Real-time In-App Notifications
    // -------------------------------------------------------------------------
    console.log('[Test 5/8] Verifying real-time in-app notifications...');
    await page.click('#btn-header-notifications');
    await page.waitForSelector('.drawer-content', { timeout: 4000 });
    await page.waitForSelector('.notif-card', { timeout: 6000 });
    const notifCount = await page.locator('.notif-card').count();
    console.log('  Notifications in drawer count:', notifCount);
    assert.ok(notifCount >= 1, 'Resident should have received at least 1 notification for submission');

    const notifTitle = await page.locator('.notif-card-title >> nth=0').innerText();
    console.log('  Notification title:', notifTitle);
    assert.ok(notifTitle.includes('Registered') || notifTitle.includes('Fault') || notifTitle.includes('Complaint'), 'Title should describe submitted report');

    // Screenshot of Notifications Drawer
    await page.screenshot({ path: 'C:/streetlight-fault-system/docs/screenshots/resident_notifications.png', fullPage: true });
    console.log('  [SAVED] docs/screenshots/resident_notifications.png\n');

    await page.click('button[aria-label="Close notifications"]');
    await page.waitForTimeout(400);

    // -------------------------------------------------------------------------
    // Point 6: My Complaints Page (Search, Filters, Cards)
    // -------------------------------------------------------------------------
    console.log('[Test 6/8] Testing My Complaints page...');
    await page.click('#desktop-nav-reports');
    await page.waitForSelector('.report-item-card', { timeout: 5000 });
    const complaintCardsCount = await page.locator('.report-item-card').count();
    console.log('  Complaint cards rendered:', complaintCardsCount);
    assert.strictEqual(complaintCardsCount, 1, 'Should show exactly 1 submitted complaint');

    // Test Search Filter
    await page.fill('.search-input', reportCode);
    await page.waitForTimeout(300);
    const searchMatchCount = await page.locator('.report-item-card').count();
    assert.strictEqual(searchMatchCount, 1, 'Search by report code should match');

    await page.fill('.search-input', 'NONEXISTENT_CODE_XYZ');
    await page.waitForTimeout(300);
    const noMatchCount = await page.locator('.report-item-card').count();
    assert.strictEqual(noMatchCount, 0, 'Search by non-existent query should yield 0 results');
    await page.click('.btn-clear-search');
    await page.waitForTimeout(300);

    // Screenshot of My Complaints
    await page.screenshot({ path: 'C:/streetlight-fault-system/docs/screenshots/resident_my_complaints.png', fullPage: true });
    console.log('  [SAVED] docs/screenshots/resident_my_complaints.png\n');

    // -------------------------------------------------------------------------
    // Point 7: Complaint Details & Lifecycle Timeline
    // -------------------------------------------------------------------------
    console.log('[Test 7/8] Testing Complaint Details and Lifecycle Timeline...');
    await page.click('.report-item-card >> nth=0');
    await page.waitForSelector('.report-detail-container', { timeout: 6000 });

    const detailCode = await page.locator('#detail-report-code').innerText();
    assert.strictEqual(detailCode, reportCode, 'Detail code should match submitted code');

    const timelineNodes = await page.locator('.timeline-node').count();
    console.log('  Timeline audit nodes count:', timelineNodes);
    assert.ok(timelineNodes >= 1, 'Timeline must show initial SUBMITTED audit record');

    // Screenshot of Complaint Details & Timeline
    await page.screenshot({ path: 'C:/streetlight-fault-system/docs/screenshots/resident_complaint_timeline.png', fullPage: true });
    console.log('  [SAVED] docs/screenshots/resident_complaint_timeline.png\n');

    // -------------------------------------------------------------------------
    // Point 8: Mobile Responsiveness Verification (390x844 iPhone 12/13/14)
    // -------------------------------------------------------------------------
    console.log('[Test 8/8] Testing mobile responsiveness (390x844)...');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(500);

    // Click mobile Profile tab to view Resident Dashboard
    const profileBtn = page.locator('.mobile-nav .nav-item:has-text("Profile")');
    if (await profileBtn.isVisible()) {
      await profileBtn.click();
    }
    await page.waitForSelector('.dashboard-container', { timeout: 6000 });

    const mobileNavVisible = await page.locator('.mobile-nav').isVisible();
    assert.ok(mobileNavVisible, 'Mobile navigation bar must be visible on mobile viewport');

    // Verify counters on mobile
    await page.waitForFunction(() => document.querySelector('#stat-total-submitted')?.innerText !== '—', { timeout: 6000 });
    const mobileTotalSub = await page.locator('#stat-total-submitted').innerText();
    assert.strictEqual(mobileTotalSub, '1', 'Dashboard counter should now show 1 submitted complaint');
    console.log('  [PASS] Mobile dashboard updated with dynamic counter: 1.');

    // Screenshot of Mobile Dashboard
    await page.screenshot({ path: 'C:/streetlight-fault-system/docs/screenshots/resident_mobile_dashboard.png', fullPage: true });
    console.log('  [SAVED] docs/screenshots/resident_mobile_dashboard.png\n');

    console.log('=== ALL RESIDENT PORTAL VERIFICATION CHECKS PASSED SUCCESSFULLY! ===\n');
  } finally {
    await browser.close();
  }
}

runResidentPortalVerification().catch((err) => {
  console.error('Resident portal verification error:', err);
  process.exit(1);
});
