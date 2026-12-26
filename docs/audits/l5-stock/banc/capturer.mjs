// Banc de capture du Stock L5 : rend l'écran RÉEL (Vite) à la taille de sa planche, avec les données d'exemple
// de la maquette, et pose la capture à côté de la planche. Aucun serveur : /api/** est intercepté.
//   (cd frontend && npx vite --port 5199 --host 127.0.0.1 &)
//   PORT=5199 node docs/audits/l5-stock/banc/capturer.mjs Plus TelAccueil …      (sans nom : tous)
// Écrit banc/captures/<Nom>.png (réel) et <Nom>-paire.png (planche à gauche, réel à droite), puis une ligne JSON :
// débordements, textes trop petits, cibles trop basses, boutons dorés, erreurs de console, routes non servies.
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { MAINTENANT, page as liste, reponseCommune } from './base.mjs'

const require = createRequire(import.meta.url)
let pw
try { pw = require('playwright') } catch { pw = createRequire('/usr/lib/node_modules/')('playwright') }
const ICI = path.dirname(fileURLToPath(import.meta.url))
const BASE = `http://127.0.0.1:${process.env.PORT || 5199}`
const SORTIE = process.env.SORTIE || path.join(ICI, 'captures')
fs.mkdirSync(SORTIE, { recursive: true })
const noms = process.argv.slice(2).length ? process.argv.slice(2)
  : fs.readdirSync(path.join(ICI, 'ecrans')).map((f) => f.replace(/\.mjs$/, ''))

// Le Maroc est revenu à l'heure GMT (lib/dateLocale.js) : les « +01:00 » des échantillons se lisent ici comme l'heure écrite.
const heureEcrite = (t) => t.replaceAll('+01:00', 'Z')
const navigateur = await pw.chromium.launch({ args: ['--lang=fr-FR'] })
async function capturer(nom) {
  // { url, qui = 'reda', maintenant, reponse(chemin, query, methode, corps), prep(page), planche = nom }
  const ecran = (await import(pathToFileURL(path.join(ICI, 'ecrans', `${nom}.mjs`)))).default
  const telephone = nom.startsWith('Tel')
  const taille = telephone ? { width: 390, height: 844 } : { width: 1440, height: 900 }
  const ctx = await navigateur.newContext({ viewport: taille, deviceScaleFactor: 1, isMobile: telephone, hasTouch: telephone, locale: 'fr-FR', timezoneId: 'UTC' })
  await ctx.addInitScript(() => { for (const c of ['taqinor-pwa-install-dismissed', 'taqinor:welcome:seen:v1', 'taqinor:gps:consent']) localStorage.setItem(c, '1') })
  const pg = await ctx.newPage()
  await pg.clock.setFixedTime(new Date(heureEcrite(ecran.maintenant || MAINTENANT)))
  const erreurs = []; const nonServies = new Set()
  pg.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text().slice(0, 200)) })
  pg.on('pageerror', (e) => erreurs.push(String(e).slice(0, 200)))
  await pg.route((u) => u.pathname.startsWith('/api/'), (route) => {
    const req = route.request(); const u = new URL(req.url())
    const p = u.pathname.replace(/^\/api\/django|^\/api/, '')
    let corps = ecran.reponse?.(p, u.searchParams, req.method(), req.postDataJSON?.bind(req)) ?? undefined
    if (corps === undefined && req.method() === 'GET') corps = reponseCommune(p, u.searchParams, ecran.qui || 'reda')
    if (corps === undefined) { nonServies.add(`${req.method()} ${p}`); corps = req.method() === 'GET' ? liste([]) : { ok: true, id: 1 } }
    return route.fulfill({ status: 200, contentType: 'application/json', body: heureEcrite(JSON.stringify(corps)) })
  })
  await pg.goto(BASE + ecran.url, { waitUntil: 'domcontentloaded' })
  await pg.locator('.st-coque').waitFor({ timeout: 40000 })
  await pg.waitForLoadState('networkidle').catch(() => {})
  await pg.evaluate(() => document.fonts.ready)
  await pg.waitForTimeout(400)
  if (ecran.prep) await ecran.prep(pg)
  const reel = path.join(SORTIE, `${nom}.png`)
  await pg.screenshot({ path: reel, animations: 'disabled' })
  const mesures = await pg.evaluate(({ w, h, tel }) => {
    const mot = (e) => (e.innerText || e.getAttribute('aria-label') || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 40)
    const r = { deborde: [], petits: [], basses: [], dores: 0, hauteurPage: document.documentElement.scrollHeight, largeurPage: document.documentElement.scrollWidth }
    for (const e of document.querySelectorAll('.stock-l5, .stock-l5 *')) {
      if (e.closest('svg, .sr-only')) continue
      const b = e.getBoundingClientRect(); const c = getComputedStyle(e)
      if (!b.width || c.visibility === 'hidden') continue
      if (b.right > w + 1 || b.left < -1) r.deborde.push(mot(e))
      if (e.scrollWidth > e.clientWidth + 1 && c.display !== 'inline' && e.clientWidth && c.overflowX !== 'visible') r.deborde.push(`coupé : ${mot(e)}`)
      if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(c.fontSize) < (tel ? 13 : 12)) r.petits.push(mot(e))
      if (/^(BUTTON|A|SELECT|INPUT)$/.test(e.tagName)) {
        if (c.backgroundColor === 'rgb(226, 181, 74)') r.dores += 1
        const cible = e.closest('label') && e.tagName === 'INPUT' ? e.closest('label').getBoundingClientRect() : b
        if (c.display !== 'inline' && cible.height < (tel ? 48 : 44)) r.basses.push(`${mot(e)} ${Math.round(cible.height)}`)
      }
    }
    for (const k of ['deborde', 'petits', 'basses']) r[k] = [...new Set(r[k])].slice(0, 12)
    return r
  }, { w: taille.width, h: taille.height, tel: telephone })
  const planche = path.join(ICI, '../maquettes/captures', `${ecran.planche || nom}.png`)
  if (fs.existsSync(planche)) {
    const b64 = (f) => `data:image/png;base64,${fs.readFileSync(f).toString('base64')}`
    const paire = await ctx.newPage()
    await paire.setViewportSize({ width: taille.width * 2 + 20, height: taille.height })
    await paire.setContent(`<body style="margin:0;display:flex;gap:20px;background:#c00"><img src="${b64(planche)}"><img src="${b64(reel)}"></body>`)
    await paire.screenshot({ path: path.join(SORTIE, `${nom}-paire.png`) })
  }
  console.log(nom, JSON.stringify({ ...mesures, erreurs: [...new Set(erreurs)].slice(0, 4), nonServies: [...nonServies].filter((x) => x.includes('/stock/') || x.includes('/installations/')) }))
  await ctx.close()
}
let rates = 0
for (const nom of noms) await capturer(nom).catch((e) => { rates += 1; console.log(nom, 'ÉCHEC', String(e).slice(0, 400)) })
await navigateur.close()
process.exit(rates ? 1 : 0)
