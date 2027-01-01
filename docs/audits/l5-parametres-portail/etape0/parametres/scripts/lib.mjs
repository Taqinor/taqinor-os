import { writeFileSync } from 'node:fs'
import { ouvrir, ECRAN } from 'file:///C:/dev/taqinor-pile-chl5/connexion.mjs'
export { ECRAN }
// Le Chromium attendu par ce Playwright (1254) n'est plus sur le poste : on prend la version 1260 installée.
import { createRequire } from 'node:module'
const { chromium } = createRequire('C:/dev/taqinor-pile-chl5/nm2/')('playwright')
const lancer = chromium.launch.bind(chromium)
chromium.launch = (o = {}) => lancer({ ...o, executablePath: 'C:/Users/kasri/AppData/Local/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-win64/chrome-headless-shell.exe' })
export const BASE = 'C:/dev/taqinor-os/.claude/worktrees/zen-panini-90baac/docs/audits/l5-parametres-portail/etape0/parametres'
export const tailles = { bur: { width: 1440, height: 900 }, tel: { width: 390, height: 844 } }
export const court = { rev_directeur: 'dir', rev_responsable: 'resp', rev_commercial: 'com', rev_technicien: 'tech' }
export async function session(role, vue = 'bur') {
  const opts = vue === 'tel' ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}
  const s = await ouvrir(role, tailles[vue], opts)
  const log = { role, vue, console: [], reseau: [], mesures: {}, notes: [], captures: [] }
  s.page.on('console', (m) => { if (m.type() === 'error') log.console.push({ url: s.page.url(), t: m.text().slice(0, 300) }) })
  s.page.on('pageerror', (e) => log.console.push({ url: s.page.url(), t: 'pageerror ' + e.message.slice(0, 300) }))
  s.page.on('response', (r) => { if (r.status() >= 400) log.reseau.push({ s: r.status(), m: r.request().method(), u: r.url().replace(ECRAN, ''), page: s.page.url().replace(ECRAN, '') }) })
  s.log = log
  s.n = 0
  s.cap = async (parcours, full = false) => {
    s.n += 1
    const nom = `${vue}-${court[role]}-${parcours}-${s.n}.png`
    await s.page.screenshot({ path: `${BASE}/captures/${nom}`, fullPage: full })
    log.captures.push({ nom, url: s.page.url().replace(ECRAN, '') })
    return nom
  }
  s.aller = async (chemin, attente = 1800) => {
    const t0 = Date.now()
    await s.page.goto(ECRAN + chemin)
    await s.page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {})
    const ms = Date.now() - t0
    await s.page.waitForTimeout(attente)
    return ms
  }
  s.fin = async (fichier) => {
    writeFileSync(`${BASE}/json/${fichier}.json`, JSON.stringify(log, null, 1))
    await s.browser.close()
  }
  return s
}
export async function mesurer(page) {
  return page.evaluate(() => {
    const vis = (e) => { const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none' }
    const main = document.querySelector('main') || document.body
    const tailles = new Set()
    for (const e of main.querySelectorAll('*')) {
      if (!vis(e)) continue
      if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) tailles.add(getComputedStyle(e).fontSize)
    }
    const cibles = [...main.querySelectorAll('button,a,input,select,textarea,[role=switch],[role=tab]')].filter(vis).map((e) => Math.round(e.getBoundingClientRect().height))
    return {
      taillesTexte: [...tailles].sort(), nbCibles: cibles.length, ciblesSous32: cibles.filter((h) => h < 32).length,
      ciblesSous44: cibles.filter((h) => h < 44).length,
      champs: [...main.querySelectorAll('input,select,textarea')].filter(vis).length,
      boutons: [...main.querySelectorAll('button')].filter(vis).length,
      hauteurPage: document.documentElement.scrollHeight, largeur: document.documentElement.scrollWidth,
      h: [...main.querySelectorAll('h1,h2,h3')].filter(vis).map((e) => e.tagName + ':' + e.textContent.trim().slice(0, 60)),
    }
  })
}
