import { ouvrir as login, ECRAN } from 'file:///C:/dev/taqinor-pile-chl5/connexion.mjs'
import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
// le navigateur attendu (1254) n'est pas installé sur ce poste : on lance le 1260, sans toucher connexion.mjs
const { chromium } = createRequire('C:/dev/taqinor-pile-chl5/nm2/')('playwright')
const lancer = chromium.launch.bind(chromium)
chromium.launch = (o = {}) => lancer({ ...o, executablePath: 'C:/Users/kasri/AppData/Local/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-win64/chrome-headless-shell.exe', args: ['--lang=fr-FR'] })
export { ECRAN }
export const BASE = 'C:/dev/taqinor-os/.claude/worktrees/zen-panini-90baac/docs/audits/l5-parametres-portail/etape0/taches'
export const PHONE = { width: 390, height: 844 }
export const DESK = { width: 1440, height: 900 }
export async function session(role, vue) {
  const phone = vue === 'tel'
  const s = await login(role, phone ? PHONE : DESK, phone ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {})
  const log = { console: [], net: [], steps: [], api: [] }
  s.page.on('console', (m) => { if (m.type() === 'error') log.console.push(m.text().slice(0, 250)) })
  s.page.on('pageerror', (e) => log.console.push('PAGEERROR ' + e.message.slice(0, 250)))
  s.page.on('response', (r) => { const u = r.url().replace(ECRAN, ''); if (r.status() >= 400) log.net.push(`${r.status()} ${r.request().method()} ${u}`); else if (r.request().method() !== 'GET' && u.includes('/api/')) log.api.push(`${r.status()} ${r.request().method()} ${u}`) })
  let n = 0
  const shot = async (parcours, label, full = false) => {
    n++
    const f = `${vue}-${role.replace('rev_', '')}-${parcours}-${String(n).padStart(2, '0')}.png`
    await s.page.screenshot({ path: `${BASE}/captures/${f}`, fullPage: full })
    log.steps.push({ f, label, url: s.page.url().replace(ECRAN, '') })
    return f
  }
  const settle = async (ms = 900) => { await s.page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {}); await s.page.waitForTimeout(ms) }
  const goto = async (p) => { const t = Date.now(); await s.page.goto(ECRAN + p); await settle(); return Date.now() - t }
  const text = async () => (await s.page.locator('body').innerText()).replace(/\n+/g, ' | ')
  const dom = async () => s.page.evaluate(() => {
    const vis = (e) => { const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none' }
    const sizes = new Set()
    document.querySelectorAll('body *').forEach((e) => { if (vis(e) && [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) sizes.add(getComputedStyle(e).fontSize) })
    const cibles = [...document.querySelectorAll('button,a[href],input,select,textarea,[role=button],[role=tab],[role=checkbox]')].filter(vis).map((e) => { const r = e.getBoundingClientRect(); return { t: (e.getAttribute('aria-label') || e.innerText || e.placeholder || e.type || '').trim().slice(0, 40), w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y) } })
    return { sizes: [...sizes], nCibles: cibles.length, petites: cibles.filter((c) => c.h < 32 || c.w < 32), cibles, scrollW: document.documentElement.scrollWidth, innerW: innerWidth, h: document.documentElement.scrollHeight }
  })
  const save = (name) => writeFileSync(`${BASE}/json/${name}.json`, JSON.stringify(log, null, 1))
  return { ...s, log, shot, settle, goto, text, dom, save }
}
