const fs = require('fs');
const path = require('path');
const { chromium } = require('C:/dev/taqinor-pile-revue/outils-ecran/node_modules/playwright');
const BASE = 'http://127.0.0.1:5260';
const DIR = path.resolve(__dirname, '..');
const CAP = path.join(DIR, 'captures');

function creds(user) {
  const l = fs.readFileSync('C:/dev/taqinor-pile-revue/comptes.txt', 'utf8').split(/\r?\n/)
    .find(x => x.trim().split(/[\s;:|,]+/)[0] === user);
  const p = l.trim().split(/[\s;:|,]+/);
  return { user, pass: p[p.length - 1] };
}

async function session(role, view = 'bureau') {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(view === 'tel'
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'fr-FR' }
    : { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
  const page = await ctx.newPage();
  const log = { role, view, errors: [], net: [], writes: [], steps: [] };
  page.on('console', m => { if (m.type() === 'error') log.errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', e => log.errors.push('PAGEERROR ' + e.message.slice(0, 300)));
  page.on('response', r => {
    const u = r.url().replace(BASE, '');
    if (r.status() >= 400) log.net.push(`${r.status()} ${r.request().method()} ${u}`);
    const m = r.request().method();
    if (!['GET', 'OPTIONS', 'HEAD'].includes(m) && !/token|login/.test(u)) log.writes.push(`${r.status()} ${m} ${u}`);
  });
  await page.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  const c = creds('anon_' + role);
  await page.locator('input:not([type=password]):not([type=hidden]):not([type=checkbox])').first().fill(c.user);
  await page.locator('input[type=password]').first().fill(c.pass);
  await page.locator('button[type=submit]').first().click();
  await page.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 20000 });
  await settle(page);
  let n = 0;
  const S = {
    browser, ctx, page, log, role, view,
    async shot(name, full = false) {
      n += 1;
      const f = `${view}-${role}-${name}-${n}.png`;
      await page.screenshot({ path: path.join(CAP, f), fullPage: full });
      log.steps.push({ cap: f, url: page.url().replace(BASE, '') });
      return f;
    },
    async goto(u) { const t = Date.now(); await page.goto(BASE + u, { waitUntil: 'domcontentloaded' }); await settle(page); return Date.now() - t; },
    async end(file) {
      fs.writeFileSync(path.join(DIR, 'scripts', file + '.json'), JSON.stringify(log, null, 1));
      await browser.close();
    },
  };
  return S;
}

async function settle(page) {
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(700);
}

async function measure(page) {
  return page.evaluate(() => {
    const vis = e => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
    const main = document.querySelector('main') || document.body;
    const sizes = {};
    main.querySelectorAll('*').forEach(e => { if (vis(e) && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) { const s = getComputedStyle(e).fontSize; sizes[s] = (sizes[s] || 0) + 1; } });
    const targets = [...main.querySelectorAll('button,a,input:not([type=hidden]),select,textarea,[role=tab],[role=switch]')].filter(vis).map(e => e.getBoundingClientRect().height);
    return {
      url: location.pathname + location.search,
      h1: [...document.querySelectorAll('h1,h2')].filter(vis).map(e => e.textContent.trim()).slice(0, 8),
      sizes, targets: targets.length, under32: targets.filter(h => h < 32).length, under44: targets.filter(h => h < 44).length,
      scrollH: document.documentElement.scrollHeight, vh: innerHeight,
      overflowX: document.documentElement.scrollWidth > innerWidth + 1 ? document.documentElement.scrollWidth : 0,
    };
  });
}

module.exports = { session, settle, measure, BASE, DIR, fs, path };
