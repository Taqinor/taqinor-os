// Outils communs des parcours « Rôles et connexion ». Les sessions (cookies) restent dans le scratchpad, jamais dans le dépôt.
import { ouvrir, ECRAN } from 'file:///C:/dev/taqinor-pile-chl5/connexion.mjs'
import { createRequire } from 'node:module'
import { existsSync, writeFileSync } from 'node:fs'
const require = createRequire('C:/dev/taqinor-pile-chl5/nm2/')
export const { chromium } = require('playwright')
// Le navigateur de la révision attendue n'est pas installé : on prend la 1260, comme les autres lecteurs.
const lancer = chromium.launch.bind(chromium)
chromium.launch = (o = {}) => lancer({ executablePath: 'C:/Users/kasri/AppData/Local/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-win64/chrome-headless-shell.exe', ...o })
export { ECRAN }
export const R = 'C:/dev/taqinor-os/.claude/worktrees/zen-panini-90baac/docs/audits/l5-parametres-portail/etape0/roles'
const ETAT = 'C:/Users/kasri/AppData/Local/Temp/claude/s/653987169228/scratchpad/etat'
export const BUREAU = { width: 1440, height: 900 }
export const TEL = { width: 390, height: 844 }
export const TELOPT = { hasTouch: true, isMobile: true, deviceScaleFactor: 2 }

export function ecouter(page, journal) {
  page.on('console', (m) => { if (m.type() === 'error') journal.console.push(m.text().slice(0, 200)) })
  page.on('response', (r) => { if (r.status() >= 400) journal.reseau.push(`${r.status()} ${r.request().method()} ${r.url().replace(ECRAN, '')}`) })
}
export function nouveauJournal() { return { console: [], reseau: [], mesures: {}, notes: [] } }

export async function session(profil, vue = 'bur') {
  const taille = vue === 'tel' ? TEL : BUREAU
  const options = vue === 'tel' ? TELOPT : {}
  const fichier = `${ETAT}/${profil}-${vue}.json`
  if (existsSync(fichier)) {
    const browser = await chromium.launch()
    const context = await browser.newContext({ viewport: taille, locale: 'fr-FR', storageState: fichier, ...options })
    const page = await context.newPage()
    await page.goto(`${ECRAN}/dashboard`)
    await page.waitForLoadState('networkidle').catch(() => {})
    await page.waitForTimeout(800)
    if (!new URL(page.url()).pathname.startsWith('/login')) return { browser, context, page, fichier }
    await browser.close()
  }
  const s = await ouvrir(profil, taille, options)
  await s.page.waitForLoadState('networkidle').catch(() => {})
  return { ...s, fichier }
}
export async function fermer(s) {
  await s.context.storageState({ path: s.fichier }).catch(() => {})
  await s.browser.close()
}
export async function calme(page, ms = 700) {
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
  await page.waitForTimeout(ms)
}
export async function aller(page, chemin) {
  const t = Date.now()
  await page.goto(ECRAN + chemin)
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
  const ms = Date.now() - t
  await page.waitForTimeout(700)
  return ms
}
export const photo = (page, nom, plein = false) => page.screenshot({ path: `${R}/captures/${nom}.png`, fullPage: plein })
export const mesurer = (page) => page.evaluate(() => {
  const visible = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' }
  const tailles = new Set()
  for (const e of document.querySelectorAll('body *')) {
    if (!visible(e)) continue
    if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) tailles.add(getComputedStyle(e).fontSize)
  }
  const cibles = [...document.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,[role=tab],[role=switch],[role=checkbox]')].filter(visible)
  const h = cibles.map((e) => Math.round(e.getBoundingClientRect().height)).sort((a, b) => a - b)
  return {
    url: location.pathname + location.search,
    titre: (document.querySelector('h1,h2')?.innerText || '').slice(0, 80),
    taillesTexte: [...tailles].sort(), nbCibles: h.length,
    hauteurMin: h[0], hauteurMediane: h[Math.floor(h.length / 2)], ciblesSous40: h.filter((x) => x < 40).length,
    debordeX: document.documentElement.scrollWidth - window.innerWidth,
    hauteurPage: document.documentElement.scrollHeight,
  }
})
export const texte = (page, sel = 'body', max = 4000) => page.locator(sel).first().innerText().then((t) => t.slice(0, max)).catch(() => '')
export const ecrire = (nom, obj) => writeFileSync(`${R}/mesures/${nom}.json`, JSON.stringify(obj, null, 1))
