// Outils communs des parcours (instrument 127.0.0.1:5261).
import { writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
export { ouvrir } from 'file:///C:/dev/taqinor-pile-chl5/connexion.mjs'
const require = createRequire('C:/dev/taqinor-pile-chl5/nm2/')
export const { chromium } = require('playwright')
// Playwright 1.65 attend chromium 1254, absent du poste : on lance le 1260 installé (connexion.mjs partage cet objet).
const lancer = chromium.launch.bind(chromium)
chromium.launch = (o = {}) => lancer({ executablePath: 'C:/Users/kasri/AppData/Local/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-win64/chrome-headless-shell.exe', ...o })
export const BASE = 'http://127.0.0.1:5261'
export const DIR = 'C:/dev/taqinor-os/.claude/worktrees/zen-panini-90baac/docs/audits/l5-parametres-portail/etape0/portail'
mkdirSync(DIR + '/captures', { recursive: true })
export const BUREAU = { width: 1440, height: 900 }
export const TEL = { width: 390, height: 844 }
export const OPTS_TEL = { hasTouch: true, isMobile: true, deviceScaleFactor: 2 }
export function brancher(page, j) {
  page.setDefaultTimeout(12000)
  page.on('console', (m) => { if (m.type() === 'error') j.console.push({ url: page.url().replace(BASE, ''), t: m.text().slice(0, 250) }) })
  page.on('pageerror', (e) => j.console.push({ url: page.url().replace(BASE, ''), t: 'pageerror ' + String(e).slice(0, 250) }))
  page.on('response', (r) => { if (r.status() >= 400) j.reseau.push({ s: r.status(), m: r.request().method(), u: r.url().replace(BASE, '') }) })
}
export const journal = () => ({ console: [], reseau: [], etapes: {} })
export async function calme(page, ms = 700) {
  try { await page.waitForLoadState('networkidle', { timeout: 8000 }) } catch {}
  await page.waitForTimeout(ms)
}
export const cap = (page, nom, full = false) => page.screenshot({ path: `${DIR}/captures/${nom}.png`, fullPage: full })
export const texte = (page, n = 2500, sel = 'body') => page.evaluate(([n, sel]) => (document.querySelector(sel) || document.body).innerText.slice(0, n), [n, sel])
export async function mesure(page) {
  return page.evaluate(() => {
    const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' }
    const tailles = new Set()
    document.querySelectorAll('body *').forEach((e) => { if (vis(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) tailles.add(getComputedStyle(e).fontSize) })
    const cibles = [...document.querySelectorAll('button,a[href],input,select,textarea,[role=tab],[role=button]')].filter(vis)
    const petites = cibles.filter((e) => e.getBoundingClientRect().height < 44)
    return {
      url: location.pathname + location.search,
      titre: [...document.querySelectorAll('h1,h2')].map((e) => e.textContent.trim()).slice(0, 6),
      onglets: [...document.querySelectorAll('[role=tab]')].filter(vis).map((e) => e.textContent.trim()),
      nav: [...document.querySelectorAll('nav a, nav button')].filter(vis).map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent.trim(), x: Math.round(r.x), fin: Math.round(r.right), h: Math.round(r.height) } }),
      taillesTexte: [...tailles].sort(),
      cibles: cibles.length,
      ciblesSous44: petites.length,
      petites: petites.slice(0, 10).map((e) => ({ t: (e.textContent || e.getAttribute('aria-label') || e.name || e.type || '').trim().slice(0, 30), h: Math.round(e.getBoundingClientRect().height) })),
      debordement: document.documentElement.scrollWidth - window.innerWidth,
      hauteurPage: document.documentElement.scrollHeight,
      lang: document.documentElement.lang, dir: document.documentElement.dir || document.querySelector('[dir]')?.getAttribute('dir') || '',
    }
  })
}
export const ecrire = (nom, obj) => writeFileSync(`${DIR}/${nom}`, JSON.stringify(obj, null, 1), 'utf8')
