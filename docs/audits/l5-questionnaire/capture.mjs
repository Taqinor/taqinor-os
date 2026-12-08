import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire('C:/dev/taqinor-os/frontend/package.json');
const pw = require('playwright');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'captures', process.env.TAG || 'T0');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE || 'http://127.0.0.1:4391';
const TOKENS = (process.env.TOKENS || 'res,pro,agri').split(',');
const ONLY_WEBKIT = process.env.ONLY_WEBKIT === '1';

const VIEWS = {
  mobile: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};

// Measure inside the page.
const measure = () => {
  const vis = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0';
  };
  const root = document.querySelector('main') || document.body;
  const controls = [...root.querySelectorAll('input:not([type=hidden]), select, textarea, button[type=button]')].filter(vis);
  const sizes = new Set();
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    if (!n.textContent.trim()) continue;
    const el = n.parentElement;
    if (!el || !vis(el) || ['SCRIPT', 'STYLE'].includes(el.tagName)) continue;
    sizes.add(getComputedStyle(el).fontSize);
  }
  const tappables = [...root.querySelectorAll('button, input:not([type=hidden]), select, textarea, a[href], label')]
    .filter(vis)
    .filter((el) => el.tagName !== 'LABEL' || el.querySelector('input[type=radio],input[type=checkbox]'));
  let minH = null;
  for (const el of tappables) {
    const h = el.getBoundingClientRect().height;
    if (minH === null || h < minH) minH = h;
  }
  const labels = [...root.querySelectorAll('label, legend, h1, h2, h3, p, button')]
    .filter(vis)
    .map((e) => (e.innerText || '').trim().replace(/\s+/g, ' '))
    .filter(Boolean);
  return {
    controls: controls.length,
    fontSizes: sizes.size,
    fontSizeList: [...sizes].sort(),
    minTapH: minH === null ? null : Math.round(minH * 10) / 10,
    scrollHeight: document.documentElement.scrollHeight,
    texts: [...new Set(labels)],
  };
};

const errors = [];
const mesures = {};

async function run(browserType, bname, token, vname, suffix) {
  const browser = await browserType.launch();
  const ctx = await browser.newContext({ ...VIEWS[vname], locale: 'fr-FR' });
  const page = await ctx.newPage();
  const tag = `${bname}:${token}:${vname}`;
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag} console: ${m.text().slice(0, 200)}`); });
  page.on('pageerror', (e) => errors.push(`${tag} pageerror: ${String(e).slice(0, 200)}`));
  await page.goto(`${BASE}/questionnaire/${token}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  let i = 1;
  for (; i <= 25; i++) {
    const nn = String(i).padStart(2, '0');
    await page.screenshot({ path: path.join(OUT, `${token}-${vname}${suffix}-${nn}.png`), fullPage: true });
    const m = await page.evaluate(measure);
    if (vname === 'mobile') (mesures[token + suffix] ??= []).push({ screen: nn, ...m });
    const merci = await page.getByText(/Merci/).first().isVisible().catch(() => false);
    const btn = page.getByRole('button', { name: /^\s*(Continuer|Envoyer|Terminer|Valider)/ }).first();
    if (merci && !(await btn.isVisible().catch(() => false))) break;
    if (!(await btn.isVisible().catch(() => false))) { errors.push(`${tag} no Continuer button on screen ${nn}`); break; }
    await btn.click();
    await page.waitForTimeout(900);
  }
  await browser.close();
}

for (const token of TOKENS) {
  for (const v of ['mobile', 'desktop']) {
    if (!ONLY_WEBKIT) await run(pw.chromium, 'chromium', token, v, '');
  }
}
if (ONLY_WEBKIT || process.env.WEBKIT === '1') {
  try { await run(pw.webkit, 'webkit', 'res', 'mobile', '-webkit'); } catch (e) { errors.push('webkit failed: ' + String(e).slice(0, 300)); }
}
const mf = path.join(OUT, ONLY_WEBKIT ? 'mesures-webkit.json' : 'mesures.json');
fs.writeFileSync(mf, JSON.stringify(mesures, null, 1));
fs.writeFileSync(path.join(OUT, 'errors.txt'), errors.join('\n'));
console.log('done; errors:', errors.length);
console.log(errors.join('\n'));
