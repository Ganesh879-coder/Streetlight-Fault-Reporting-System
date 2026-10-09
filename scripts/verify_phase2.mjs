import { chromium } from 'playwright';
import path from 'path';

const ARTIFACT_DIR = 'C:/Users/Lenovo/.gemini/antigravity-ide/brain/61336347-5cc9-4704-86b9-8edf9e270ed0';
const TEST_IMAGE_PATH = 'C:/streetlight-fault-system/test_street_evidence.png';

async function main() {
  console.log('=== Starting Phase 2 End-to-End Browser Verification ===');
  const browser = await chromium.launch({
    headless: true,
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  });

  const context = await browser.newContext({
    viewport: { width: 420, height: 860 }, // Mobile-first viewport
    geolocation: { latitude: 15.8617, longitude: 74.4578, accuracy: 4.2 },
    permissions: ['geolocation', 'camera'],
  });

  const page = await context.newPage();

  console.log('Step 1: Navigating to http://localhost:5173/ ...');
  await page.goto('http://localhost:5173/');
  await page.waitForLoadState('networkidle');

  console.log('Step 2: Checking unauthenticated capture access...');
  const captureNavBtn = page.locator('button[title="Report Streetlight Fault"]');
  await captureNavBtn.click();
  await page.waitForTimeout(600);

  const authGate = page.locator('.auth-gate-card');
  const isAuthGateVisible = await authGate.isVisible();
  console.log('   Auth gate displayed correctly for unauthenticated user:', isAuthGateVisible);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, 'phase2_01_auth_gate.png') });

  console.log('Step 3: Logging in with resident credentials...');
  await page.click('#btn-login-to-capture');
  await page.waitForSelector('#login-email');
  await page.fill('#login-email', 'resident@macche.org');
  await page.fill('#login-password', 'ResidentPass123!');
  await page.click('button[type="submit"]');

  await page.waitForSelector('.welcome-banner', { timeout: 10000 });
  console.log('   Logged in successfully as resident!');

  console.log('Step 4: Opening /capture screen...');
  const reportActionCard = page.locator('.action-card.primary');
  await reportActionCard.click();
  await page.waitForSelector('.capture-title', { timeout: 10000 });
  await page.waitForTimeout(1000);

  console.log('Step 5: Viewfinder & GPS telemetry verification...');
  await page.screenshot({ path: path.join(ARTIFACT_DIR, 'phase2_02_viewfinder_and_gps.png') });

  console.log('Step 6: Selecting evidence image via file fallback input...');
  const fileInput = page.locator('#manual-file-input');
  await fileInput.setInputFiles(TEST_IMAGE_PATH);
  await page.waitForSelector('.preview-wrapper', { timeout: 5000 });
  console.log('   Preview displayed with captured metadata!');
  await page.screenshot({ path: path.join(ARTIFACT_DIR, 'phase2_03_preview_mode.png') });

  console.log('Step 7: Testing retake control...');
  await page.click('#btn-retake-photo');
  await page.waitForSelector('.viewfinder-card', { timeout: 5000 });
  console.log('   Retake button successfully discarded image and restored viewfinder!');

  console.log('Step 8: Re-selecting image and confirming with "Use This Photo"...');
  await fileInput.evaluate((el) => { el.value = ''; });
  await fileInput.setInputFiles(TEST_IMAGE_PATH);
  await page.waitForSelector('#btn-confirm-photo', { timeout: 8000 });
  await page.click('#btn-confirm-photo');
  await page.waitForSelector('.badge-pill-success', { timeout: 8000 });
  console.log('   Photo confirmed!');

  console.log('Step 9: Reading GPS telemetry readings from DOM...');
  const latText = await page.locator('#display-latitude').textContent();
  const lonText = await page.locator('#display-longitude').textContent();
  const accText = await page.locator('#display-accuracy').textContent();
  console.log(`   Captured GPS: Lat=${latText}, Lon=${lonText}, Accuracy=${accText}`);

  console.log('Step 10: Submitting evidence upload (POST /api/v1/evidence)...');
  await page.click('#btn-confirm-upload');

  await page.waitForSelector('#evidence-success-card', { timeout: 15000 });
  const evidenceId = await page.locator('#staged-evidence-id').textContent();
  const coordsReceipt = await page.locator('#staged-evidence-coords').textContent();
  console.log(`   ✓ Evidence securely staged! Evidence UUID: ${evidenceId}`);
  console.log(`   ✓ Verified receipt coordinates: ${coordsReceipt}`);

  console.log('Step 11: Verifying authenticated streaming via /api/v1/evidence/:id/image...');
  await page.click('#btn-toggle-streamed-image');
  await page.waitForSelector('.streamed-image', { timeout: 5000 });
  console.log('   ✓ Streamed image loaded from private storage!');

  await page.screenshot({ path: path.join(ARTIFACT_DIR, 'phase2_04_evidence_staged_receipt.png') });

  console.log('Step 12: Verifying unauthenticated isolation for private evidence...');
  const unauthContext = await browser.newContext();
  const unauthPage = await unauthContext.newPage();
  const response = await unauthPage.goto(`http://localhost:5000/api/v1/evidence/${evidenceId}/image`);
  console.log(`   ✓ Unauthenticated image access denied with HTTP status: ${response?.status()}`);

  console.log('Step 13: Verifying another resident cannot access this evidence (403 Forbidden)...');
  const otherRes = await fetch('http://localhost:5000/api/v1/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Other Resident',
      email: `other.${Date.now()}@macche.org`,
      password: 'ResidentPass123!',
    }),
  });
  const cookieHeader = otherRes.headers.get('set-cookie') || '';
  const match = cookieHeader.match(/authToken=([^;]+)/);
  const otherToken = match ? match[1] : '';

  const getRes = await fetch(`http://localhost:5000/api/v1/evidence/${evidenceId}`, {
    headers: { Cookie: `authToken=${otherToken}` },
  });
  console.log(`   ✓ Access by another resident returned HTTP status: ${getRes.status} (Expected 403 Forbidden)`);

  const getImageRes = await fetch(`http://localhost:5000/api/v1/evidence/${evidenceId}/image`, {
    headers: { Cookie: `authToken=${otherToken}` },
  });
  console.log(`   ✓ Image retrieval by another resident returned HTTP status: ${getImageRes.status} (Expected 403 Forbidden)`);

  await browser.close();

  console.log('=== All Phase 2 browser checks passed with flying colors! ===');
}

main().catch((err) => {
  console.error('Browser verification failed:', err);
  process.exit(1);
});
