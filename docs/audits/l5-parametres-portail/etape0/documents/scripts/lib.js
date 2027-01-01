const path = require('path'); const fs = require('fs');
const { chromium } = require('C:/dev/taqinor-pile-revue/outils-ecran/node_modules/playwright');
const BASE = 'http://127.0.0.1:5260';
const ROOT = path.resolve(__dirname, '..');
const users = {};
for (const l of fs.readFileSync('C:/dev/taqinor-pile-revue/comptes.txt','utf8').split(/\r?\n/)) {
  const p = l.split('|').map(s=>s.trim()); if (p.length>=3) users[p[0]] = p[2];
}
const ROLES = { admin:'anon_admin', resp:'anon_resp', com:'anon_commercial', tech:'anon_tech' };
function watch(page, log) {
  page.on('console', m => { if (m.type()==='error') log.console.push(m.text().slice(0,300)); });
  page.on('pageerror', e => log.console.push('PAGEERR '+e.message.slice(0,300)));
  page.on('response', r => { if (r.status()>=400) log.net.push(r.status()+' '+r.request().method()+' '+r.url().replace(BASE,'')); });
}
async function session(role, view, opts={}) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(view==='tel'
    ? { viewport:{width:390,height:844}, deviceScaleFactor:2, isMobile:true, hasTouch:true, acceptDownloads:true }
    : { viewport:{width:1440,height:900}, acceptDownloads:true });
  const stateFile = path.join(require('os').tmpdir(), `l5ged-state-${role}.json`);
  const page = await ctx.newPage();
  const log = { console:[], net:[], steps:[], measures:{} };
  watch(page, log);
  await page.goto(BASE+'/login', { waitUntil:'domcontentloaded' });
  await page.waitForTimeout(800);
  const user = page.locator('input[autocomplete="username"], input[name="username"], input[type="text"]').first();
  if (await user.count()) {
    await user.fill(ROLES[role]);
    await page.locator('input[type="password"]').first().fill(users[ROLES[role]]);
    await page.locator('button[type="submit"]').first().click();
    await page.waitForTimeout(2500);
  }
  let n = 0;
  const shot = async (parcours, full=false) => { n++; const f = `${view}-${role}-${parcours}-${n}.png`; await page.screenshot({ path: path.join(ROOT,'captures',f), fullPage: full }); log.steps.push('shot '+f+' url='+page.url().replace(BASE,'')); return f; };
  const done = async (name) => { fs.writeFileSync(path.join(ROOT,'json',name+'.json'), JSON.stringify(log,null,2)); await browser.close(); };
  return { browser, ctx, page, log, shot, done };
}
const settle = async (page, ms=1200) => { await page.waitForLoadState('networkidle',{timeout:15000}).catch(()=>{}); await page.waitForTimeout(ms); };
async function measure(page) {
  return page.evaluate(() => {
    const vis = e => { const r=e.getBoundingClientRect(); const s=getComputedStyle(e); return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'; };
    const main = document.querySelector('main') || document.body;
    const sizes = new Set(); for (const e of main.querySelectorAll('*')) if (vis(e) && [...e.childNodes].some(c=>c.nodeType===3&&c.textContent.trim())) sizes.add(getComputedStyle(e).fontSize);
    const targets = [...main.querySelectorAll('button,a,[role=button],[role=tab],input,select,textarea')].filter(vis).map(e=>{const r=e.getBoundingClientRect(); return {t:(e.innerText||e.getAttribute('aria-label')||e.placeholder||e.tagName).trim().slice(0,40), w:Math.round(r.width), h:Math.round(r.height), x:Math.round(r.x), y:Math.round(r.y)};});
    return { url: location.pathname+location.search, sizes:[...sizes], nTargets:targets.length, small: targets.filter(t=>t.h<40||t.w<40).length, tabs:[...main.querySelectorAll('[role=tab]')].filter(vis).map(e=>e.innerText.trim()), overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth, offscreen: targets.filter(t=>t.x+t.w>window.innerWidth+1), targets };
  });
}
module.exports = { BASE, ROOT, session, settle, measure, users, ROLES, watch, chromium };
