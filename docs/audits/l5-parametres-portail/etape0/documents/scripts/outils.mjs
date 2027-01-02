import { ouvrir, ECRAN } from 'file:///C:/dev/taqinor-pile-chl5/connexion.mjs'
import { writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
export const require_ = createRequire('C:/dev/taqinor-pile-chl5/nm2/')
export const { chromium } = require_('playwright')
export { ECRAN }
// Playwright 1.65 attend un navigateur non installe sur ce poste : on pointe celui qui l'est (1260).
const EXE = 'C:/Users/kasri/AppData/Local/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-win64/chrome-headless-shell.exe'
const _launch = chromium.launch.bind(chromium)
chromium.launch = (o = {}) => _launch({ executablePath: EXE, ...o })
export const ROOT = 'C:/dev/taqinor-os/.claude/worktrees/zen-panini-90baac/docs/audits/l5-parametres-portail/etape0/documents'
const STATE = 'C:/Users/kasri/AppData/Local/Temp/claude/s/653987169228/scratchpad/ged-etat'
mkdirSync(STATE, { recursive: true })
export const ROLES = { dir: 'rev_directeur', resp: 'rev_responsable', com: 'rev_commercial', tech: 'rev_technicien' }
export const vp = (v) => v === 'tel' ? { width: 390, height: 844 } : { width: 1440, height: 900 }
export async function session(role, view = 'bur') {
  const opts = view === 'tel' ? { deviceScaleFactor: 2, isMobile: true, hasTouch: true } : {}
  opts.acceptDownloads = true
  const f = `${STATE}/${role}.json`
  let browser, context, page
  if (existsSync(f)) {
    browser = await chromium.launch()
    context = await browser.newContext({ viewport: vp(view), locale: 'fr-FR', storageState: f, ...opts })
    page = await context.newPage()
    await page.goto(ECRAN + '/'); await page.waitForTimeout(1500)
    if (page.url().includes('/login')) { await browser.close(); browser = null }
  }
  if (!browser) {
    ;({ browser, context, page } = await ouvrir(ROLES[role], vp(view), opts))
    await page.waitForTimeout(1000)
    await context.storageState({ path: f })
  }
  const log = { console: [], net: [], api: [], steps: [], m: {} }
  page.on('console', (m) => { if (m.type() === 'error') log.console.push(m.text().slice(0, 300)) })
  page.on('pageerror', (e) => log.console.push('PAGEERR ' + e.message.slice(0, 300)))
  page.on('request', (r) => { if (r.url().includes('/api/') && r.method() !== 'GET') log.api.push(r.method() + ' ' + r.url().replace(ECRAN, '')) })
  page.on('response', async (r) => { if (r.status() >= 400) { let b = ''; try { b = (await r.text()).slice(0, 250) } catch {} log.net.push(r.status() + ' ' + r.request().method() + ' ' + r.url().replace(ECRAN, '') + ' ' + b) } })
  const shot = async (parcours, full = false) => { const f2 = `${view}-${role}-${parcours}.png`; await page.screenshot({ path: `${ROOT}/captures/${f2}`, fullPage: full }); log.steps.push('shot ' + f2 + ' url=' + page.url().replace(ECRAN, '')); return f2 }
  const done = async (name) => { try { await context.storageState({ path: f }) } catch {} writeFileSync(`${ROOT}/json/${name}.json`, JSON.stringify(log, null, 1)); await browser.close() }
  return { browser, context, page, log, shot, done }
}
export const settle = async (page, ms = 800) => { await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(ms) }
export const go = async (page, path, ms) => { const t = Date.now(); await page.goto(ECRAN + path); await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {}); const d = Date.now() - t; await page.waitForTimeout(ms ?? 700); return d }
export const texte = async (page, n = 2500, sel = 'body') => (await page.locator(sel).first().innerText()).replace(/\n{2,}/g, '\n').slice(0, n)
export async function measure(page) {
  return page.evaluate(() => {
    const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' }
    const main = document.querySelector('[role=dialog]') || document.querySelector('main') || document.body
    const sizes = new Set(); for (const e of main.querySelectorAll('*')) if (vis(e) && [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) sizes.add(getComputedStyle(e).fontSize)
    const targets = [...main.querySelectorAll('button,a,[role=button],[role=tab],input,select,textarea')].filter(vis).map((e) => { const r = e.getBoundingClientRect(); return { t: (e.innerText || e.getAttribute('aria-label') || e.title || e.placeholder || e.tagName).trim().slice(0, 40), w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y) } })
    return { url: location.pathname + location.search, sizes: [...sizes], nTargets: targets.length, small: targets.filter((t) => t.h < 40 || t.w < 40).length, tabs: [...main.querySelectorAll('[role=tab]')].filter(vis).map((e) => e.innerText.trim()), overflowX: document.documentElement.scrollWidth - window.innerWidth, offscreen: targets.filter((t) => t.x + t.w > window.innerWidth + 1), targets }
  })
}
