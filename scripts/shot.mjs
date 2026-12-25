// Captura el menú de Duelo rápido (chip Harpia) y la cabina en vuelo con Playwright.
import { chromium } from 'playwright-core';
const base = process.env.SHOT_BASE || 'http://localhost:4173/';
const out = process.env.SHOT_OUT || 'shots';
const executablePath = process.env.CHROME_PATH || undefined;
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const contexts = [
  { name: 'escritorio', viewport: { width: 1440, height: 900 } },
  { name: 'movil', viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
];
for (const c of contexts) {
  const ctx = await browser.newContext({ viewport: c.viewport, isMobile: !!c.isMobile, hasTouch: !!c.hasTouch, deviceScaleFactor: c.deviceScaleFactor || 1 });
  const page = await ctx.newPage();
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__machone && window.__machone.ready, null, { timeout: 60000 });
  await page.click('[data-go="quick"]');
  await page.waitForSelector('#quick-maps .chip');
  await page.click('#quick-maps .chip[data-v="harpia"]');
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/harpia-${c.name}-quick.png` });
  await page.click('#quick-start');
  await page.waitForFunction(() => window.__machone.session && window.__machone.session.phase === 'fly', null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/harpia-${c.name}-vuelo.png` });
  await ctx.close();
}
await browser.close();
console.log('ok');
