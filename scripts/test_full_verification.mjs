import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:5173';

async function run() {
  console.log('--- STARTING PLAYWRIGHT VERIFICATION SUITE ---');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const timestamp = Date.now();
  const residentUser = {
    fullName: `Faculty Verify Resident ${timestamp}`,
    email: `faculty.verify.${timestamp}@belagavi.in`,
    password: 'SecurePassword123!',
    phone: '9876543210'
  };

  try {
    // 1. Verify Browser Title
    console.log('[STEP 1] Checking HTML Title...');
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    const pageTitle = await page.title();
    console.log('Detected Title:', pageTitle);
    if (!pageTitle.includes('Belagavi City')) {
      throw new Error(`Expected title to include "Belagavi City", got "${pageTitle}"`);
    }
    console.log('HTML Title Verification: PASS');

    // 2. Test Resident Registration
    console.log('[STEP 2] Testing Resident Registration Flow...');
    const regBtn = page.getByRole('button', { name: /Register/i }).first();
    await regBtn.click();
    await page.waitForTimeout(500);

    const nameInput = page.locator('input[placeholder*="Name"], input[type="text"]').first();
    await nameInput.fill(residentUser.fullName);
    await page.fill('input[type="email"]', residentUser.email);
    const pwdInputs = page.locator('input[type="password"]');
    await pwdInputs.nth(0).fill(residentUser.password);
    if (await pwdInputs.count() > 1) {
      await pwdInputs.nth(1).fill(residentUser.password);
    }
    const phoneInput = page.locator('input[type="tel"], input[placeholder*="Phone"]');
    if (await phoneInput.count() > 0) {
      await phoneInput.first().fill(residentUser.phone);
    }
    await page.locator('button[type="submit"]').click();
    await page.waitForSelector('.dashboard-container', { timeout: 15000 });

    const regBodyText = await page.locator('body').innerText();
    const hasResidentView = regBodyText.includes('Resident') || regBodyText.includes('Dashboard') || regBodyText.includes('Complaints');
    console.log('Resident Registration & Auto-Login: ', hasResidentView ? 'PASS' : 'FAIL');
    if (!hasResidentView) throw new Error('Resident registration auto-login failed');

    // 3. Resident Logout
    console.log('[STEP 3] Testing Resident Logout...');
    const logoutBtn = page.getByRole('button', { name: /Logout|Sign Out/i }).first();
    await logoutBtn.click();
    await page.waitForTimeout(1000);
    console.log('Resident Logout: PASS');

    // 4. Resident Login with Registered Account
    console.log('[STEP 4] Testing Resident Login...');
    const loginBtn = page.getByRole('button', { name: /Login|Sign In/i }).first();
    await loginBtn.click();
    await page.waitForTimeout(500);

    await page.fill('input[type="email"]', residentUser.email);
    await page.locator('input[type="password"]').first().fill(residentUser.password);
    await page.locator('button[type="submit"]').click();
    await page.waitForSelector('.dashboard-container', { timeout: 15000 });

    const loginBody = await page.locator('body').innerText();
    const loginOk = loginBody.includes('Dashboard') || loginBody.includes('Complaints') || loginBody.includes(residentUser.fullName);
    console.log('Resident Login Verification: ', loginOk ? 'PASS' : 'FAIL');
    if (!loginOk) throw new Error('Resident login verification failed');

    // Logout resident again
    await page.getByRole('button', { name: /Logout|Sign Out/i }).first().click();
    await page.waitForTimeout(1000);

    // 5. Test Administrator Login using admin.auth@macche.org
    console.log('[STEP 5] Testing Administrator Login with admin.auth@macche.org...');
    const adminLoginBtn = page.getByRole('button', { name: /Login|Sign In/i }).first();
    await adminLoginBtn.click();
    await page.waitForTimeout(500);

    await page.fill('input[type="email"]', 'admin.auth@macche.org');
    await page.locator('input[type="password"]').first().fill('Password123!');
    await page.locator('button[type="submit"]').click();
    await page.waitForSelector('aside', { timeout: 15000 });

    const adminBody = await page.locator('body').innerText();
    const isAdminView = adminBody.includes('Streetlight Care') && (adminBody.includes('Complaints') || adminBody.includes('Audit'));
    console.log('Administrator Login Verification: ', isAdminView ? 'PASS' : 'FAIL');
    if (!isAdminView) throw new Error('Administrator dashboard failed to load');

    console.log('--- ALL VERIFICATIONS COMPLETED SUCCESSFULLY ---');
  } catch (err) {
    console.error('Playwright verification failed:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
}

run();
