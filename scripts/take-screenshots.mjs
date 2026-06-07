/**
 * take-screenshots.mjs
 * Captures screenshots of every page/step for README documentation.
 * Usage:  node scripts/take-screenshots.mjs
 */

import puppeteer from 'puppeteer';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { mkdir } from 'fs/promises';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, '..', 'docs', 'screenshots');
const BASE = 'http://localhost:5174';

const VIEWPORT = { width: 1440, height: 900, deviceScaleFactor: 2 };

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function click(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (el) el.click();
  }, selector);
}

async function run() {
  await mkdir(OUT, { recursive: true });

  const browser = await puppeteer.launch({
    headless: true,
    defaultViewport: VIEWPORT,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const page = await browser.newPage();

  // Clear sessionStorage so onboarding shows
  await page.goto(BASE, { waitUntil: 'networkidle0', timeout: 15000 });
  await page.evaluate(() => sessionStorage.clear());
  await page.reload({ waitUntil: 'networkidle0', timeout: 15000 });
  await sleep(1500);

  // 1. Onboarding Step 1 — EN
  console.log('📸 01 — Onboarding Step 1 (EN)');
  await page.screenshot({ path: join(OUT, '01_onboarding_intro_en.png') });

  // 2. Onboarding Step 1 — 中文
  console.log('📸 02 — Onboarding Step 1 (中文)');
  await click(page, '[data-set-lang="zh"]');
  await sleep(600);
  await page.screenshot({ path: join(OUT, '02_onboarding_intro_zh.png') });

  // 3. Consent (中文)
  console.log('📸 03 — Consent (中文)');
  await click(page, '#ob-btn-next-1');
  await sleep(600);
  await page.screenshot({ path: join(OUT, '03_onboarding_consent_zh.png') });

  // 4. Consent (EN)
  console.log('📸 04 — Consent (EN)');
  await click(page, '[data-set-lang="en"]');
  await sleep(600);
  await page.screenshot({ path: join(OUT, '04_onboarding_consent_en.png') });

  // 5. Name step — agree checkbox first, then next
  console.log('📸 05 — Name (EN)');
  await click(page, '#ob-consent-check');
  await sleep(300);
  await click(page, '#ob-btn-next-2');
  await sleep(600);
  await page.screenshot({ path: join(OUT, '05_onboarding_name_en.png') });

  // 6. Name step — 中文
  console.log('📸 06 — Name (中文)');
  await click(page, '[data-set-lang="zh"]');
  await sleep(600);
  await page.screenshot({ path: join(OUT, '06_onboarding_name_zh.png') });

  // 7. Complete onboarding → Main page
  console.log('📸 07 — Main Landing');
  await page.type('#ob-participant-name', 'Test User', { delay: 50 });
  await sleep(300);
  await click(page, '#ob-btn-start');
  await sleep(1200);
  await page.screenshot({ path: join(OUT, '07_main_landing.png') });

  // 8. Trainee page
  console.log('📸 08 — Trainee Page');
  await page.goto(BASE + '/trainee.html', { waitUntil: 'networkidle0', timeout: 20000 });
  await sleep(3000);
  await page.screenshot({ path: join(OUT, '08_trainee_page.png') });

  // 9. Instructor page
  console.log('📸 09 — Instructor Page');
  await page.goto(BASE + '/instructor.html', { waitUntil: 'networkidle0', timeout: 20000 });
  await sleep(2000);
  await page.screenshot({ path: join(OUT, '09_instructor_page.png') });

  // 10. Admin page
  console.log('📸 10 — Admin Page');
  await page.goto(BASE + '/admin.html', { waitUntil: 'networkidle0', timeout: 20000 });
  await sleep(2000);
  await page.screenshot({ path: join(OUT, '10_admin_page.png') });

  await browser.close();
  console.log('');
  console.log('✅ All 10 screenshots saved to docs/screenshots/');
}

run().catch((err) => {
  console.error('❌ Screenshot failed:', err.message);
  process.exit(1);
});
