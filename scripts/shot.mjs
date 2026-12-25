// Capturas locales (preview): escritorio 1440x900 y móvil 390x844 sobre Harpia Voronoi.
import { chromium } from '/workspace/homes/1b4343b6937bdc0795c738d0/.npm/_npx/2334a3ea0ef73d73/node_modules/playwright-core/index.mjs';

const BASE = process.env.BASE || 'http://localhost:4173';
const OUT = 'shots';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function run(name, viewport, isMobile) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile, hasTouch: isMobile });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') console.log('[console]', name, m.text().slice(0, 200)); });
  page.on('pageerror', (e) => console.log('[pageerror]', name, String(e).slice(0, 200)));
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__machone && window.__machone.ready, null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  // ir a Duelo rápido desde el menú
  const quickBtn = page.locator('button', { hasText: /DUELO RÁPIDO|Duelo rápido|DUELO/i }).first();
  try { await quickBtn.click({ timeout: 5000 }); } catch (e) { console.log('no quick btn', name, e.message.slice(0, 80)); }
  await page.waitForTimeout(700);
  // elegir mapa Harpia
  const chip = page.locator('.chip', { hasText: 'Harpia Voronoi' }).first();
  if (await chip.count()) { await chip.click(); await page.waitForTimeout(500); }
  await page.screenshot({ path: `${OUT}/harpia-${name}-quick.png` });
  // despegar
  const go = page.locator('button', { hasText: /DESPEGAR|Despegar/i }).first();
  try { await go.click({ timeout: 5000 }); } catch (e) { console.log('no despegar', name, e.message.slice(0, 80)); }
  await page.waitForTimeout(3500);
  await page.screenshot({ path: `${OUT}/harpia-${name}-vuelo.png` });
  const info = await page.evaluate(() => {
    const m = window.__machone;
    const w = m?.session?.world;
    const g = [];
    for (const [x, z] of [[0, 0], [400, 400], [-800, 300], [1500, 0]]) g.push([x, z, w ? +w.groundY(x, z).toFixed(2) : null]);
    return { key: w?.key, name: w?.name, hasBytes: !!m?.harpiaBytes, bytes: m?.harpiaBytes?.length, ground: g, spawn: w?.spawn, phase: m?.session?.phase };
  });
  console.log(name, JSON.stringify(info));
  await ctx.close();
}

await run('escritorio', { width: 1440, height: 900 }, false);
await run('movil', { width: 390, height: 844 }, true);
await browser.close();
