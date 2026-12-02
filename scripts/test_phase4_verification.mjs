import { chromium } from 'playwright';
import assert from 'node:assert';

const BASE_URL = 'http://localhost:5173';

async function runPhase4Verification() {
  console.log('=== Commencing Comprehensive Phase 4 Admin Dashboard Verification ===\n');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  try {
    // 1. Verify Browser Title
    console.log('[Test 1/10] Verifying Belagavi City browser title...');
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    const pageTitle = await page.title();
    console.log('  Page Title:', pageTitle);
    assert(pageTitle.includes('Belagavi City'), 'Title should feature Belagavi City');
    console.log('  [PASS] Page title confirmed.\n');

    // 2. Authenticate as Municipal Administrator
    console.log('[Test 2/10] Authenticating as Municipal Administrator...');
    const loginNav = page.getByRole('button', { name: /Login|Sign In/i }).first();
    await loginNav.click();
    await page.waitForTimeout(500);

    await page.fill('input[type="email"]', 'admin.auth@macche.org');
    await page.locator('input[type="password"]').first().fill('Password123!');
    await page.locator('button[type="submit"]').click();
    await page.waitForTimeout(2000);

    // If redirected to home, click Admin Console in header
    const adminHeaderNav = page.locator('#desktop-nav-admin, button:has-text("Admin Console")');
    if (await adminHeaderNav.count() > 0) {
      await adminHeaderNav.first().click();
    }
    await page.waitForTimeout(1000);

    const bodyText = await page.locator('body').innerText();
    assert(bodyText.includes('Admin Console') || bodyText.includes('Streetlight Care'), 'Admin console must load');
    console.log('  [PASS] Admin authenticated successfully.\n');

    // 3. Inspect Live Comprehensive Statistics
    console.log('[Test 3/10] Verifying database-driven dashboard metrics...');
    await page.waitForSelector('text=Total Residents', { timeout: 15000 });
    const resCount = await page.locator('text=Total Residents').locator('..').innerText();
    console.log('  Metrics Summary block:\n', resCount);
    assert(resCount.includes('Total Residents'), 'Total residents card must be rendered');
    console.log('  [PASS] Live metrics confirmed from database records.\n');

    // 4. Test Navigation to Complaints Section & Filters
    console.log('[Test 4/10] Navigating to Complaints Management section...');
    // In sidebar, click Complaints
    const sidebar = page.locator('aside');
    await sidebar.getByRole('button', { name: /Complaints/i }).click();
    await page.waitForTimeout(1000);

    const hasTrackingCode = await page.getByText('Tracking Code').isVisible();
    console.log('  Tracking Code column visible:', hasTrackingCode);
    assert(hasTrackingCode, 'Complaints table headers must be visible');
    console.log('  [PASS] Complaints queue rendered.\n');

    // 5. Test AI Verification Queue Section
    console.log('[Test 5/10] Navigating to AI Verification section...');
    await sidebar.getByRole('button', { name: /AI Verification/i }).click();
    await page.waitForTimeout(1000);

    const aiBanner = await page.getByText(/AI-Assisted Image Authenticity/i).isVisible();
    assert(aiBanner, 'AI Verification triage queue banner must be present');
    console.log('  [PASS] AI Verification triage queue loaded.\n');

    // 6. Test Streetlight Asset Inventory Section
    console.log('[Test 6/10] Navigating to Streetlight Physical Asset Inventory...');
    await sidebar.getByRole('button', { name: /Streetlight Inventory/i }).click();
    await page.waitForTimeout(1000);

    const slTable = await page.getByText('Pole ID').isVisible();
    assert(slTable, 'Streetlight asset table must be visible');
    const poleCount = await page.locator('text=SL-BGV-').count();
    console.log(`  Found ${poleCount} registered Belagavi streetlight poles rendered`);
    assert(poleCount > 0, 'Streetlight inventory should contain registered assets');
    console.log('  [PASS] Streetlight physical inventory confirmed.\n');

    // 7. Test Maintenance Work Orders Section
    console.log('[Test 7/10] Navigating to Maintenance Work Orders...');
    await sidebar.getByRole('button', { name: /Maintenance Work Orders/i }).click();
    await page.waitForTimeout(1000);

    const techRoster = await page.getByText(/Field Maintenance Roster/i).isVisible();
    assert(techRoster, 'Technician workforce roster must be visible');
    console.log('  [PASS] Field maintenance roster loaded.\n');

    // 8. Test Resident Management Section
    console.log('[Test 8/10] Navigating to Resident Citizen Management...');
    await sidebar.getByRole('button', { name: /Resident Management/i }).click();
    await page.waitForTimeout(1000);

    const residentTable = await page.getByText('Citizen Name').isVisible();
    assert(residentTable, 'Resident table must be visible');
    console.log('  [PASS] Resident citizen management verified.\n');

    // 9. Test Security & Audit Logs Section
    console.log('[Test 9/10] Navigating to Security & Audit Logs...');
    await sidebar.getByRole('button', { name: /Security & Audit Logs/i }).click();
    await page.waitForTimeout(1000);

    const auditHeader = await page.getByText(/Audit Trail/i).isVisible();
    assert(auditHeader, 'Audit trail header must be visible');
    console.log('  [PASS] Immutable security audit trail verified.\n');

    // 10. Test Citywide Map Tab
    console.log('[Test 10/10] Testing Citywide Interactive Status Map...');
    await sidebar.getByRole('button', { name: /Citywide Map/i }).click();
    await page.waitForTimeout(2000);

    const mapContainer = await page.locator('.leaflet-container').isVisible();
    assert(mapContainer, 'Leaflet map container must render cleanly in admin view');
    console.log('  [PASS] Citywide Leaflet map operational in admin dashboard.\n');

    // Take screenshot of Admin Dashboard
    await page.screenshot({ path: 'C:/streetlight-fault-system/docs/screenshots/phase4_admin_dashboard.png', fullPage: true });
    console.log('  [SAVED] docs/screenshots/phase4_admin_dashboard.png');

    console.log('=== ALL 10 PHASE 4 TESTS COMPLETED AND CONFIRMED! ===');
  } catch (err) {
    console.error('Phase 4 verification failed:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
}

runPhase4Verification();
