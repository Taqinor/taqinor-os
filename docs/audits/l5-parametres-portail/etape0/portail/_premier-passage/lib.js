// Outils communs des parcours (lecture d'écran, étape 0 L5 - portail).
const fs = require('fs')
const path = require('path')
const { chromium } = require('C:/dev/taqinor-pile-revue/outils-ecran/node_modules/playwright')
const BASE = 'http://127.0.0.1:5260'
const DIR = __dirname
const CAP = path.join(DIR, 'captures')
const VUES = {
  bureau: { viewport: { width: 1440, height: 900 } },
  tel: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
}
// mot de passe lu dans le fichier des comptes, jamais recopié
function motDePasse(nom) {
  const l = fs.readFileSync('C:/dev/taqinor-pile-revue/comptes.txt', 'utf8').split(/\r?\n/)
    .find((x) => x.split('|')[0].trim() === nom)
  return l.split('|').pop().trim()
}
async function ouvrir(vue, journal) {
  const b = await chromium.launch()
  const ctx = await b.newContext({ ...VUES[vue], locale: 'fr-FR', timezoneId: 'Africa/Casablanca', acceptDownloads: true })
  const page = await ctx.newPage()
  page.setDefaultTimeout(12000)
  brancher(page, journal)
  return { b, ctx, page }
}
function brancher(page, journal) {
  page.on('console', (m) => { if (m.type() === 'error') journal.console.push({ url: page.url(), t: m.text().slice(0, 300) }) })
  page.on('pageerror', (e) => journal.console.push({ url: page.url(), t: 'pageerror ' + String(e).slice(0, 300) }))
  page.on('response', (r) => { if (r.status() >= 400) journal.reseau.push({ s: r.status(), m: r.request().method(), u: r.url().replace(BASE, '') }) })
}
async function calme(page, ms = 700) {
  try { await page.waitForLoadState('networkidle', { timeout: 8000 }) } catch {}
  await page.waitForTimeout(ms)
}
async function connexion(page, nom, mdp) {
  await page.goto(BASE + '/login', { waitUntil: 'domcontentloaded' })
  await page.getByPlaceholder('Entrez votre identifiant').fill(nom)
  await page.locator('input[type="password"]').first().fill(mdp || motDePasse(nom))
  await page.locator('button[type="submit"]').click()
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 })
  await calme(page)
}
async function cap(page, nom, full = false) {
  await page.screenshot({ path: path.join(CAP, nom + '.png'), fullPage: full })
}
async function mesure(page) {
  return page.evaluate(() => {
    const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' }
    const tailles = new Set()
    document.querySelectorAll('body *').forEach((e) => { if (vis(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) tailles.add(getComputedStyle(e).fontSize) })
    const cibles = [...document.querySelectorAll('button,a[href],input,select,textarea,[role=tab],[role=button]')].filter(vis)
    const petites = cibles.filter((e) => { const r = e.getBoundingClientRect(); return r.height < 44 })
    return {
      url: location.pathname + location.search,
      titre: (document.querySelector('h1')?.textContent || '').trim(),
      onglets: [...document.querySelectorAll('[role=tab]')].filter(vis).map((e) => e.textContent.trim()),
      nav: [...document.querySelectorAll('nav a, nav button')].filter(vis).map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent.trim(), x: Math.round(r.x), fin: Math.round(r.right), h: Math.round(r.height) } }),
      taillesTexte: [...tailles].sort(),
      cibles: cibles.length,
      ciblesSous44: petites.length,
      exemplesPetites: petites.slice(0, 15).map((e) => ({ t: (e.textContent || e.getAttribute('aria-label') || e.name || e.type || '').trim().slice(0, 30), h: Math.round(e.getBoundingClientRect().height) })),
      debordement: document.documentElement.scrollWidth - window.innerWidth,
      hauteurPage: document.documentElement.scrollHeight,
      dir: document.documentElement.dir || document.querySelector('[dir]')?.getAttribute('dir') || '',
    }
  })
}
const texte = (page, n = 4000) => page.evaluate((n) => document.body.innerText.slice(0, n), n)
function ecrire(nom, obj) { fs.writeFileSync(path.join(DIR, nom), JSON.stringify(obj, null, 1), 'utf8') }
module.exports = { BASE, DIR, CAP, ouvrir, brancher, calme, connexion, cap, mesure, texte, ecrire, motDePasse }
