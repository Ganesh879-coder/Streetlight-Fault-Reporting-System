import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

async function generateIcons() {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const svgPath = path.resolve('apps/web/public/icon.svg');
  const svgContent = fs.readFileSync(svgPath, 'utf-8');

  await page.setContent(`<!DOCTYPE html>
<html>
  <head>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      body, html { width: 100%; height: 100%; overflow: hidden; background: #090d16; }
      svg { width: 100%; height: 100%; display: block; }
    </style>
  </head>
  <body>
    ${svgContent}
  </body>
</html>`);

  const sizes = [
    { name: 'icon-192.png', size: 192 },
    { name: 'icon-512.png', size: 512 },
    { name: 'apple-touch-icon.png', size: 180 }
  ];

  for (const item of sizes) {
    await page.setViewportSize({ width: item.size, height: item.size });
    const outPath = path.resolve('apps/web/public', item.name);
    await page.screenshot({ path: outPath });
    console.log(`Generated ${item.name} (${item.size}x${item.size})`);
  }

  await browser.close();
  console.log('PWA icons successfully generated.');
}

generateIcons().catch(err => {
  console.error('Failed to generate icons:', err);
  process.exit(1);
});
