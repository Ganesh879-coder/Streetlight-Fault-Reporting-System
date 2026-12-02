import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:5173';

async function run() {
  console.log('--- STARTING PLAYWRIGHT REGISTRATION SUITE ---');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const timestamp = Date.now();
  const testUser = {
    fullName: `Faculty Demo Resident ${timestamp}`,
    email: `faculty.demo.${timestamp}@belagavi.in`,
    password: 'SecurePassword123!',
    phone: '9876543210'
  };

  try {
    // 1. Visit Web App
    console.log('[STEP 1] Navigating to frontend...');
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    console.log('Frontend title:', await page.title());

    // 2. Open Register Modal/Page
    console.log('[STEP 2] Opening Registration form...');
    // The web app has a Register button on header
    const registerBtn = page.getByRole('button', { name: /Register/i });
    await registerBtn.click();
    await page.waitForTimeout(500);

    const modalTitle = await page.locator('h2, h3').filter({ hasText: /Register|Create Resident Account/i }).first().textContent();
    console.log('Register modal title:', modalTitle);

    // 3. Test Validation Error (short password)
    console.log('[STEP 3] Testing form validation error display...');
    await page.fill('input[type="email"]', 'valid.test@belagavi.in');
    const nameInput = page.locator('input[placeholder*="Name"], input[type="text"]').first();
    await nameInput.fill('Test Resident');
    const pwdInputs = page.locator('input[type="password"]');
    await pwdInputs.nth(0).fill('123'); // Too short
    if (await pwdInputs.count() > 1) {
      await pwdInputs.nth(1).fill('123');
    }
    const submitBtn = page.locator('button[type="submit"]');
    await submitBtn.click();
    await page.waitForTimeout(500);

    const errorText = await page.locator('text=Password must be at least 8 characters long').first();
    const isErrorVisible = await errorText.isVisible();
    console.log('Validation error shown for short password:', isErrorVisible ? 'PASS' : 'FAIL');
    if (!isErrorVisible) throw new Error('Short password validation error was not visible');

    // 4. Test Successful Registration
    console.log(`[STEP 4] Testing Successful Registration for ${testUser.email}...`);
    await nameInput.fill(testUser.fullName);
    await page.fill('input[type="email"]', testUser.email);
    await pwdInputs.nth(0).fill(testUser.password);
    if (await pwdInputs.count() > 1) {
      await pwdInputs.nth(1).fill(testUser.password);
    }
    const phoneInput = page.locator('input[type="tel"], input[placeholder*="Phone"]');
    if (await phoneInput.count() > 0) {
      await phoneInput.first().fill(testUser.phone);
    }
    await submitBtn.click();

    // Registration automatically logs in and transitions UI to resident view
    await page.waitForSelector('.dashboard-container', { timeout: 15000 });
    const bodyText = await page.locator('body').innerText();
    const hasResidentWelcome = bodyText.includes('Resident') || bodyText.includes('Dashboard') || bodyText.includes('Complaints') || bodyText.includes(testUser.fullName);
    console.log('Resident authenticated & view updated:', hasResidentWelcome ? 'PASS' : 'FAIL');
    if (!hasResidentWelcome) throw new Error('Resident dashboard did not render after registration');

    // 5. Test Logout
    console.log('[STEP 5] Testing Logout...');
    const logoutBtn = page.getByRole('button', { name: /Logout|Sign Out/i }).first();
    await logoutBtn.click();
    await page.waitForTimeout(1000);
    console.log('Logout completed.');

    // 6. Test Duplicate Email Registration
    console.log('[STEP 6] Testing Duplicate Email Registration...');
    const regBtnAgain = page.getByRole('button', { name: /Register/i });
    await regBtnAgain.click();
    await page.waitForTimeout(500);

    const nameInput2 = page.locator('input[placeholder*="Name"], input[type="text"]').first();
    await nameInput2.fill('Duplicate Person');
    await page.fill('input[type="email"]', testUser.email);
    const pwdInputs2 = page.locator('input[type="password"]');
    await pwdInputs2.nth(0).fill(testUser.password);
    if (await pwdInputs2.count() > 1) {
      await pwdInputs2.nth(1).fill(testUser.password);
    }
    await page.locator('button[type="submit"]').click();
    await page.waitForTimeout(1000);

    const dupBodyText = await page.locator('body').innerText();
    const hasDupMsg = dupBodyText.includes('already exists') || dupBodyText.includes('Duplicate') || dupBodyText.includes('Email already');
    console.log('Duplicate email friendly error displayed:', hasDupMsg ? 'PASS' : 'FAIL');
    if (!hasDupMsg) throw new Error('Duplicate email error message was not displayed');
    console.log('Error banner in modal:', await page.locator('.bg-rose-50, .text-rose-700, [role="alert"]').innerText().catch(() => 'No alert found'));

    // Close register modal
    const closeBtn = page.getByRole('button', { name: /Cancel|Close/i }).first();
    if (await closeBtn.isVisible()) {
      await closeBtn.click();
    } else {
      await page.keyboard.press('Escape');
    }
    await page.waitForTimeout(500);

    // 7. Test Login with Registered Account
    console.log('[STEP 7] Testing Login with newly registered credentials...');
    const loginBtn = page.getByRole('button', { name: /Login|Sign In/i }).first();
    await loginBtn.click();
    await page.waitForTimeout(500);

    await page.fill('input[type="email"]', testUser.email);
    await page.locator('input[type="password"]').first().fill(testUser.password);
    await page.locator('button[type="submit"]').click();
    await page.waitForSelector('.dashboard-container', { timeout: 15000 });

    const loginBody = await page.locator('body').innerText();
    const loginSuccess = loginBody.includes('Dashboard') || loginBody.includes('Complaints') || loginBody.includes(testUser.fullName);
    console.log('Login succeeded with active resident session:', loginSuccess ? 'PASS' : 'FAIL');
    if (!loginSuccess) throw new Error('Login with newly registered credentials failed');

    console.log('--- ALL PLAYWRIGHT REGISTRATION SUITE TESTS COMPLETED SUCCESSFULLY ---');
  } catch (error) {
    console.error('Test suite failed:', error);
    process.exit(1);
  } finally {
    await browser.close();
  }
}

run();
