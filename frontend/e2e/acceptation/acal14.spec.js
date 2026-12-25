// Acceptation en direct — groupe ACAL, quatorzième lot : l'atelier, l'outil de toit et le téléphone.
//  • ACAL2166 : cinq points d'écran, chacun son étape (photo hors ligne, montants sans kWh, piste du soleil, titre long
//    à 1100 px, consigne du tracé Expert au téléphone) ;
//  • ACAL2167 : « Voir » un pan ne change jamais le mode de son besoin (automatique, puis fixé à la main) ;
//  • ACAL2176 : « Montrer au client » d'un toucher à 390 × 844, et la barre du bureau.
// Moyens : gestes réels (souris, doigt, clavier, choix de fichier). Carte : montage ACAL377 d'acal10 (clé factice servie
// par `design-context`, imagerie MapTiler refusée 403, déclarée). `builderApi.serializeLayout()` et `map.project` ne
// servent qu'à LIRE le document vivant et les pixels, jamais à remplacer un geste. Données propres à chaque étape
// (lead + calepinage au shell Django, préfixe « cloud8-D »), nettoyées.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { test, expect } from '@playwright/test'
import { groupe } from './_oracles.js'
import { py, fermerDjangoApresTout } from './_django.js'
import { RACINE } from './_enregistrement.js'
import { API_DJANGO, assurerSessionPage, lireJson } from '../helpers.js'

const etape = groupe('ACAL', ['ACAL2166', 'ACAL2167', 'ACAL2176'])
fermerDjangoApresTout()
test.describe.configure({ timeout: 900_000 })
test.use({ viewport: { width: 1440, height: 900 }, actionTimeout: 60_000 })

/** Sondes de LECTURE posées avant le code de la page (reprises d'acal10) : `__carteAtelier()`, `__builderApi()`. */
function sondes() {
  try { localStorage.setItem('taqinor-pwa-install-dismissed', '1') } catch { /* mode privé */ }
  try { localStorage.setItem('taqinor:welcome:seen:v1', '1') } catch { /* mode privé */ }
  Object.defineProperty(navigator, 'deviceMemory', { configurable: true, get: () => 16 })
  Object.defineProperty(navigator, 'hardwareConcurrency', { configurable: true, get: () => 8 })
  window.__cartes = []
  Object.defineProperty(Object.prototype, '_maxTileCacheSize', {
    configurable: true,
    get() { return undefined },
    set(v) {
      Object.defineProperty(this, '_maxTileCacheSize', { value: v, writable: true, configurable: true, enumerable: true })
      try {
        if (typeof this.getCanvas === 'function' && typeof this.project === 'function' && !window.__cartes.includes(this)) window.__cartes.push(this)
      } catch { /* sonde : jamais bloquante */ }
    },
  })
  window.__carteAtelier = () => {
    const vivantes = window.__cartes.filter((m) => {
      try { return m.getContainer()?.isConnected && m.getContainer().id === 'rp9-map' } catch { return false }
    })
    return vivantes[vivantes.length - 1] || null
  }
  window.__builderApi = () => {
    const el = document.getElementById('rp9-map')
    if (!el) return null
    const cle = Object.keys(el).find((k) => k.startsWith('__reactFiber$'))
    let f = cle ? el[cle] : null
    const estApi = (x) => x && typeof x === 'object' && typeof x.serializeLayout === 'function'
    while (f) {
      const p = f.memoizedProps
      if (p && estApi(p.builderApi?.current)) return p.builderApi.current
      if (p && estApi(p.builderApi)) return p.builderApi
      let h = f.memoizedState
      let n = 0
      while (h && typeof h === 'object' && n < 400) {
        const v = h.memoizedState
        if (v && typeof v === 'object' && estApi(v.current)) return v.current
        if (estApi(v)) return v
        h = h.next
        n += 1
      }
      f = f.return
    }
    return null
  }
}

test.beforeEach(async ({ page, context }) => {
  await context.addInitScript(sondes)
  await assurerSessionPage(page)
})

const contextesTelephone = []
test.afterEach(async () => { for (const c of contextesTelephone.splice(0)) await c.close().catch(() => undefined) })

const CAL = `${API_DJANGO}/calepinage`
const T = { timeout: 120_000 }
const marque = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`.toUpperCase()
const pan = (doc, id) => (doc?.zones || []).find((z) => z.id === id)

const PIN = { lat: 33.5731, lng: -7.5898 }
const PAN_A = [[-7.5899, 33.5732], [-7.5897, 33.5732], [-7.5897, 33.5730], [-7.5899, 33.5730]]
const PAN_B = [[-7.5896, 33.5732], [-7.5894, 33.5732], [-7.5894, 33.5730], [-7.5896, 33.5730]]
const zone = (id, label, vertices, extra = {}) => ({
  id, label, vertices, roofType: 'pitched', pitchDeg: 15, facingAzimuthDeg: 180, facingManual: true, ...extra,
})
const unPan = () => ({ version: 2, pin: PIN, activeAreaId: 'z1', zones: [zone('z1', 'Pan sud', PAN_A)] })
const deuxPans = () => ({
  version: 2, pin: PIN, activeAreaId: 'z1',
  zones: [zone('z1', 'Pan A', PAN_A, { neededAuto: true }), zone('z2', 'Pan B', PAN_B, { neededAuto: true })],
})
const vierge = () => ({ version: 2, pin: PIN, zones: [] })

// ───────────────────────────── données ─────────────────────────────
/** Lead + calepinage de la société de démonstration. `facture: null` : aucune facture, donc aucune production chiffrée. */
async function calepinageAvec(tag, layout, { facture = '3000', titre = null } = {}) {
  const m = marque()
  return py(`import json
from decimal import Decimal as D
from apps.crm.models import Lead
from apps.calepinage.models import Calepinage
from apps.ventes.domain.geometrie import layout_hash
co = U.objects.get(username='demo_admin').company
kw = {'facture_hiver': D('${facture}')} if ${facture ? 'True' : 'False'} else {}
lead = Lead.objects.create(company=co, nom='cloud8-D ${tag} ${m}', ville='Casablanca', type_installation='residentiel', **kw)
lay = json.loads(${JSON.stringify(JSON.stringify(layout))})
c = Calepinage.objects.create(company=co, lead_id=lead.pk, titre=${JSON.stringify(titre ?? `cloud8-D ${tag} ${m}`)}, roof_layout=lay, layout_hash=layout_hash(lay))
sortie({'id': c.pk, 'lead': lead.pk})`)
}

async function nettoyer(...cals) {
  const ids = cals.filter(Boolean)
  if (!ids.length) return
  await py(`from apps.crm.models import Lead
from apps.calepinage.models import Calepinage
Calepinage.objects.filter(pk__in=${JSON.stringify(ids.map((c) => Number(c.id)))}).delete()
Lead.objects.filter(pk__in=${JSON.stringify(ids.map((c) => Number(c.lead)))}).delete()
sortie(1)`)
}

const lireLayout = async (request, id) => (await lireJson(await request.get(`${CAL}/calepinages/${id}/layout/`, T), 'layout')).roof_layout

// ───────────────────────────── montage ─────────────────────────────
/** Montage ACAL377 : clé carte factice servie par `design-context`, style d'imagerie refusé (403, déclaré). */
async function carteRefusee(context, suivi) {
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    const reelle = await route.fetch()
    const corps = await reelle.json()
    corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-acal14', mapboxToken: null }
    await route.fulfill({ response: reelle, json: corps })
  })
  suivi.attendre(/api\.maptiler\.com/, 403)
  await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({
    status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}',
  }))
}

/** ACAL398 — la simulation automatique peut être REFUSÉE (409, matériel non désigné) : réponse documentée, déclarée. */
const simulationAutoAttendue = (suivi) => suivi.attendre(/\/calepinages\/\d+\/simuler\//, 409)

/** Contexte téléphone 390 × 844 TACTILE (`pointer: coarse`), même session ; la page de bureau du fixture est fermée. */
async function telephone(page, context, suivi, testInfo) {
  const ctx = await context.browser().newContext({
    baseURL: testInfo.project.use.baseURL, storageState: await context.storageState(),
    viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
    locale: 'fr-FR', timezoneId: 'Africa/Casablanca', serviceWorkers: 'block',
  })
  contextesTelephone.push(ctx)
  await ctx.addInitScript(sondes)
  await carteRefusee(ctx, suivi)
  await page.close()
  const p = suivi.surveiller(await ctx.newPage()) ?? ctx.pages()[0]
  p.setDefaultTimeout(60_000)
  return { ctx, p }
}

const attendreCarteImmobile = (page) => expect.poll(() => page.evaluate(() => {
  const m = window.__carteAtelier?.()
  return !!m && !m.isMoving() && !m.isEasing?.()
}), { timeout: 60_000, message: 'carte immobile' }).toBe(true)

/** N images rendues : on attend le rendu, jamais un délai fixe. */
const images = (page, n = 20) => page.evaluate((k) => new Promise((r) => {
  let i = 0
  const f = () => { i += 1; if (i >= k) r(); else requestAnimationFrame(f) }
  requestAnimationFrame(f)
}), n)

const ENREGISTRE = /Enregistré à \d{1,2}[:h]\d{2}/
const boutonEnregistrer = (page) => page.getByTestId('cal-enregistrer-calepinage').getByRole('button', { name: /Enregistrer le calepinage/ })

/** Ouvre l'atelier et attend la scène hydratée, la carte et l'API de lecture. `hydrate: false` : document vierge. */
async function ouvrirAtelier(page, id, { expert = false, hydrate = true } = {}) {
  await page.goto(`/calepinage/${id}${expert ? '?mode=expert' : ''}`)
  await expect(page.locator('#rp9-status'), '`#rp9-status` n’est plus « Chargement… »').not.toHaveText(/^Chargement/, { timeout: 240_000 })
  await expect.poll(() => page.evaluate(() => !!window.__carteAtelier?.() && !!window.__builderApi?.()), { ...T, message: 'carte et atelier prêts' }).toBe(true)
  if (hydrate) {
    // Scène hydratée : les pans du document sont dans l'atelier. Le bouton est offert, ou (document propre) « Enregistré à … ».
    await expect.poll(() => page.evaluate(() => window.__builderApi()?.serializeLayout?.()?.zones?.length ?? 0), { timeout: 240_000, message: 'pans du document chargés' }).toBeGreaterThan(0)
    await expect(boutonEnregistrer(page).or(page.getByTestId('cal-barre-projet').getByText(ENREGISTRE)).first(), 'état d’enregistrement écrit').toBeVisible({ timeout: 240_000 })
  }
  await attendreCarteImmobile(page)
}

const docVivant = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__builderApi()?.serializeLayout?.() ?? null)))

/** « Enregistrer le calepinage » puis relecture du document STOCKÉ. */
async function enregistrer(page, id) {
  const bouton = boutonEnregistrer(page)
  await expect(bouton, '« Enregistrer le calepinage » actif').toBeEnabled({ timeout: 60_000 })
  const ecrit = page.waitForResponse((x) => x.request().method() !== 'GET'
    && new URL(x.url()).pathname.endsWith(`/calepinages/${id}/layout/`), T)
  await bouton.click()
  const r = await ecrit
  expect(r.status(), `Enregistrer le calepinage → ${(await r.text()).slice(0, 300)}`).toBeLessThan(300)
  await expect(page.getByTestId('cal-barre-projet').getByText(ENREGISTRE), 'l’écran dit « Enregistré à … »').toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('cal-erreur-enregistrement')).toHaveCount(0)
  return lireLayout(page.request, id)
}

const DOSSIER = join(RACINE, 'docs/audits/acceptation/ACAL/captures')
async function capturer(page, nom) {
  mkdirSync(DOSSIER, { recursive: true })
  await page.screenshot({ path: join(DOSSIER, `${nom}.png`) })
}

/** Vrai quand l'élément est ce que le doigt ou la souris touche en son centre. */
const touchable = (loc) => loc.evaluate((el) => {
  const r = el.getBoundingClientRect()
  const x = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
  return !!x && (el === x || el.contains(x))
})

/** JPEG de démonstration dessiné dans le navigateur (aucun fichier de client). */
async function photoDeDemonstration(page) {
  const b64 = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 1200
    c.height = 900
    const g = c.getContext('2d')
    g.fillStyle = '#8fc1e8'
    g.fillRect(0, 0, 1200, 900)
    g.fillStyle = '#b5563c'
    g.beginPath()
    g.moveTo(150, 520)
    g.lineTo(600, 220)
    g.lineTo(1050, 520)
    g.closePath()
    g.fill()
    g.fillStyle = '#f0e3c8'
    g.fillRect(230, 520, 740, 300)
    return c.toDataURL('image/jpeg', 0.85).split(',')[1]
  })
  return { name: 'cloud8-d-toit.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(b64, 'base64') }
}

// ════════════════════════════════════════════════════════════════════════════
// ACAL2166 (1/5, ACAL1836) — relevé de visite, téléphone : une photo prise HORS LIGNE montre SA vignette « à envoyer »,
// la garde après rechargement de la page (relue sur l'appareil), puis part au retour du réseau.
// ════════════════════════════════════════════════════════════════════════════
etape('L73.2166-PHOTO', ['ACAL2166'], async ({ page, context, suivi, testInfo }) => {
  const cal = await calepinageAvec('PHOTO', unPan())
  try {
    const { ctx, p } = await telephone(page, context, suivi, testInfo)
    const lirePhotos = async () => (await lireJson(await ctx.request.get(`${CAL}/calepinages/${cal.id}/photos/`, T), 'photos')).photos
    await p.goto(`/calepinage/${cal.id}/releve`)
    const tuile = p.getByTestId('releve-photo-oblique')
    await expect(tuile).toBeVisible({ timeout: 60_000 })
    await expect(p.getByTestId('releve-photos-compte')).toHaveText(/^0 sur \d+$/)
    const fichier = await photoDeDemonstration(p)

    // Hors ligne : seuls les échecs réseau de l'API sont excusés.
    suivi.attendre(/\/api\/django\//, 'reseau')
    await ctx.setOffline(true)
    await tuile.locator('input[type=file]').setInputFiles(fichier)
    const vignette = p.getByTestId('releve-photo-oblique-vignette')
    await expect(vignette, 'la photo gardée hors ligne montre sa vignette').toBeVisible({ timeout: 60_000 })
    const image = () => vignette.evaluate((el) => ({ src: el.src, l: el.naturalWidth, h: el.naturalHeight, affichee: el.getBoundingClientRect().width }))
    await expect.poll(async () => (await image()).l, { message: 'vignette décodée' }).toBeGreaterThan(0)
    const vue = await image()
    console.log(`[2166-PHOTO] vignette hors ligne : ${JSON.stringify(vue)}`)
    expect(vue.src, 'image locale').toMatch(/^blob:/)
    expect(vue.l / vue.h, 'c’est la photo choisie (4:3)').toBeCloseTo(4 / 3, 1)
    expect(vue.affichee, 'vignette dessinée').toBeGreaterThan(40)
    await expect(p.getByTestId('releve-photo-oblique-etat')).toHaveText('à envoyer')
    await expect(p.getByTestId('releve-photos-compte')).toHaveText(/^1 sur \d+$/)
    await tuile.scrollIntoViewIfNeeded()
    await capturer(p, 'ACAL2166-photo-hors-ligne')
    expect(await lirePhotos(), 'rien n’est parti au serveur').toHaveLength(0)

    // Rechargée alors que l'envoi échoue encore : la vignette est relue dans la file de l'appareil. (Un rechargement
    // réellement hors ligne demande le service worker, bloqué dans ce projet : la page est resservie, l'envoi reste coupé.)
    const envoi = new RegExp(`/calepinages/${cal.id}/photos/`)
    const couper = (route) => (route.request().method() === 'POST' ? route.abort('internetdisconnected') : route.fallback())
    await ctx.route(envoi, couper)
    await ctx.setOffline(false)
    await p.reload()
    await expect(vignette, 'vignette relue après rechargement').toBeVisible({ timeout: 60_000 })
    await expect.poll(async () => (await image()).l).toBeGreaterThan(0)
    await expect(p.getByTestId('releve-photo-oblique-etat')).toHaveText('à envoyer')
    expect(await lirePhotos(), 'toujours rien au serveur').toHaveLength(0)

    // Retour du réseau : la photo part, l'image du serveur prend la place de la vignette locale.
    await ctx.unroute(envoi, couper)
    await ctx.setOffline(true)
    await ctx.setOffline(false)
    await expect.poll(async () => (await lirePhotos()).length, { timeout: 90_000, message: 'photo reçue par le serveur' }).toBe(1)
    await expect(vignette, 'plus de vignette « à envoyer »').toHaveCount(0, { timeout: 60_000 })
    const servie = tuile.locator('img')
    await expect(servie).toBeVisible({ timeout: 60_000 })
    await expect.poll(() => servie.evaluate((el) => el.naturalWidth), { message: 'photo du serveur décodée' }).toBeGreaterThan(0)
    await tuile.scrollIntoViewIfNeeded()
    await capturer(p, 'ACAL2166-photo-envoyee')
  } finally {
    await nettoyer(cal)
  }
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL2166 (2/5, ACAL1837) — vue client SANS production : aucune tuile kWh, et l'écran dit où sont les montants,
// au bureau comme au téléphone. Lead sans facture : aucune conception, donc aucune production servie.
// ════════════════════════════════════════════════════════════════════════════
etape('L73.2166-MONTANTS', ['ACAL2166'], async ({ page, context, suivi, testInfo }) => {
  simulationAutoAttendue(suivi)
  await carteRefusee(context, suivi)
  const cal = await calepinageAvec('MONTANTS', unPan(), { facture: null })
  try {
    await ouvrirAtelier(page, cal.id)
    const doc = await enregistrer(page, cal.id)
    expect(pan(doc, 'z1')?.geometry?.panels?.length, 'le toit porte des panneaux').toBeGreaterThan(0)

    const lire = async (p, nom) => {
      await p.goto(`/calepinage/${cal.id}/client`)
      const tuiles = p.getByTestId('client-tuiles')
      await expect(tuiles, 'tuiles de la vue client').toBeVisible(T)
      await expect(p.getByTestId('client-tuile-panneaux')).toContainText(String(pan(doc, 'z1').geometry.panels.length))
      await expect(p.getByTestId('client-attente'), '3D prête').toHaveCount(0, { timeout: 240_000 })
      await expect(p.getByTestId('client-tuile-kwh'), 'aucune production servie').toHaveCount(0)
      const mention = p.getByTestId('client-mention-montants')
      await expect(mention, 'où sont les montants').toHaveText('Les montants figurent dans le devis.')
      await expect(mention).toBeVisible()
      expect(await touchable(mention), 'mention non recouverte').toBe(true)
      const texte = await p.locator('body').innerText()
      expect(texte, 'aucun montant à l’écran').not.toMatch(/\d\s*(MAD|DH)\b/i)
      console.log(`[2166-MONTANTS] ${nom} : ${(await tuiles.innerText()).replace(/\n/g, ' | ')}`)
      await images(p)
      await capturer(p, `ACAL2166-montants-${nom}`)
    }
    await lire(page, 'bureau')
    const { p } = await telephone(page, context, suivi, testInfo)
    await lire(p, 'telephone')
  } finally {
    await nettoyer(cal)
  }
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL2166 (3/5, ACAL1838) — barre du soleil du bureau : bloc piste + repères de 50 px centré dans la barre, repères
// sous la piste sans la toucher, et la piste répond au clavier.
// ════════════════════════════════════════════════════════════════════════════
etape('L73.2166-SOLEIL', ['ACAL2166'], async ({ page, context, suivi }) => {
  simulationAutoAttendue(suivi)
  await carteRefusee(context, suivi)
  const cal = await calepinageAvec('SOLEIL', unPan())
  try {
    await page.goto(`/calepinage/${cal.id}/client`)
    const barre = page.getByTestId('client-soleil')
    await expect(barre).toBeVisible({ timeout: 240_000 })
    await expect(page.getByTestId('client-attente'), '3D prête').toHaveCount(0, { timeout: 240_000 })
    const curseur = page.getByLabel('Heure du soleil')
    await expect(curseur, 'la vue s’ouvre à midi').toHaveValue('12', T)
    const m = await barre.evaluate((b) => {
      const r = (el) => { const x = el.getBoundingClientRect(); return { haut: x.top, bas: x.bottom, h: x.height, g: x.left, d: x.right, milieu: x.top + x.height / 2 } }
      const reperes = b.querySelector('.cal-client-soleil-reperes')
      return {
        barre: r(b), piste: r(b.querySelector('.cal-client-soleil-piste')), curseur: r(b.querySelector('.cal-pan-heure')),
        reperes: r(reperes), libelles: [...reperes.children].map((s) => s.textContent), courant: reperes.querySelector('[data-courant]')?.textContent ?? null,
      }
    })
    console.log(`[2166-SOLEIL] ${JSON.stringify(m)}`)
    expect(m.piste.h, 'bloc piste + repères de 50 px').toBeCloseTo(50, 0)
    expect(Math.abs(m.piste.milieu - m.barre.milieu), 'bloc centré dans la barre').toBeLessThanOrEqual(1)
    expect(Math.abs((m.curseur.milieu - m.piste.haut) - 21), 'centre de la piste à 21 px du haut du bloc').toBeLessThanOrEqual(1)
    expect(Math.abs((m.reperes.haut - m.piste.haut) - 34), 'repères à 34 px du haut du bloc').toBeLessThanOrEqual(1)
    expect(m.reperes.bas, 'repères dans la barre').toBeLessThanOrEqual(m.barre.bas)
    expect(m.libelles, 'cinq repères').toHaveLength(5)
    expect(m.libelles.every((x) => /^\d{1,2} h$/.test(x)), `repères en heures : ${m.libelles}`).toBe(true)

    await curseur.focus()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await expect(curseur).toHaveValue('14')
    await expect(barre.locator('.cal-client-soleil-quand'), 'l’heure lue suit la piste').toContainText('14 h')
    await images(page)
    await capturer(page, 'ACAL2166-piste-soleil')
  } finally {
    await nettoyer(cal)
  }
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL2166 (4/5) — titre long à 1100 px : deux lignes au plus dans la barre, le titre entier au survol.
// ════════════════════════════════════════════════════════════════════════════
etape('L73.2166-TITRE', ['ACAL2166'], async ({ page, context, suivi }) => {
  simulationAutoAttendue(suivi)
  await carteRefusee(context, suivi)
  const titre = `cloud8-D Villa de démonstration, toiture principale et extension du garage côté jardin, deuxième dossier ${marque()}`
  const cal = await calepinageAvec('TITRE', unPan(), { titre })
  try {
    await page.setViewportSize({ width: 1100, height: 800 })
    await ouvrirAtelier(page, cal.id)
    const h = page.getByTestId('cal-projet-titre')
    await expect(h).toBeVisible()
    // La barre écrit le titre puis la ville du lead (« … — Casablanca »).
    await expect(h).toHaveText(`${titre} — Casablanca`)
    await expect(h, 'titre entier au survol').toHaveAttribute('title', `${titre} — Casablanca`)
    const m = await h.evaluate((el) => {
      const s = getComputedStyle(el)
      const g = document.createRange()
      g.selectNodeContents(el)
      const r = el.getBoundingClientRect()
      const lignes = new Set([...g.getClientRects()].filter((x) => x.top < r.bottom - 1 && x.bottom > r.top + 1).map((x) => Math.round(x.top)))
      const b = el.closest('[data-testid="cal-barre-projet"]').getBoundingClientRect()
      return { h: r.height, interligne: parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.2, lignes: lignes.size, haut: r.top, bas: r.bottom, barreHaut: b.top, barreBas: b.bottom,
        debordePage: document.documentElement.scrollWidth - window.innerWidth }
    })
    console.log(`[2166-TITRE] ${JSON.stringify(m)}`)
    expect(m.lignes, 'le titre long occupe deux lignes').toBe(2)
    expect(m.h, 'jamais plus haut que deux lignes').toBeLessThanOrEqual(2 * m.interligne + 2)
    expect(m.haut, 'dans la barre (haut)').toBeGreaterThanOrEqual(m.barreHaut)
    expect(m.bas, 'dans la barre (bas)').toBeLessThanOrEqual(m.barreBas)
    expect(m.debordePage, 'aucun défilement horizontal').toBeLessThanOrEqual(0)
    await capturer(page, 'ACAL2166-titre-1100')
  } finally {
    await nettoyer(cal)
  }
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL2166 (5/5, ACAL1272) — tracé Expert à 390 × 844 : le premier coin fait apparaître la barre du tracé, la consigne
// ne bouge pas, et le deuxième coin se pose au doigt.
// ════════════════════════════════════════════════════════════════════════════
etape('L73.2166-TRACE', ['ACAL2166'], async ({ page, context, suivi, testInfo }) => {
  simulationAutoAttendue(suivi)
  const cal = await calepinageAvec('TRACE', vierge())
  try {
    const { p } = await telephone(page, context, suivi, testInfo)
    // La conception du lead est calculée AVANT l'ouverture : le bandeau « Calcul de la conception du lead en cours » n'est pas
    // relu par la page ouverte (constat du rapport) et pousserait la consigne sous le tiroir.
    await expect.poll(async () => (await lireJson(await p.request.get(`${CAL}/calepinages/${cal.id}/design-context/`, T), 'design-context'))
      .chiffrage?.production_annuelle_kwh?.valeur ?? 0, { timeout: 240_000, intervals: [3000], message: 'conception du lead calculée' }).toBeGreaterThan(0)
    await ouvrirAtelier(p, cal.id, { expert: true, hydrate: false })
    await expect(p.locator('.cal-coque'), 'mode Expert').toHaveAttribute('data-expert', '1')
    const consigne = p.locator('#rp9-etat-vide')
    // Au premier coin, la barre du tracé arrive avec « Annuler le dernier point » ; « Terminer le tracé » s'y ajoute au troisième.
    const barre = p.locator('#rp9-undo-point')
    const terminer = p.locator('#rp9-finish')
    await expect(consigne).toBeVisible(T)
    await expect(barre, 'pas de barre du tracé avant le premier coin').toBeHidden()
    await images(p, 30)
    const lire = async () => ({
      consigne: await consigne.boundingBox(), texte: (await consigne.innerText()).replace(/\s+/g, ' '),
      barre: await barre.locator('xpath=..').boundingBox(), carteHaut: (await p.locator('#rp9-map').boundingBox()).y,
      scene: Math.round((await p.locator('#rp9-studio-scene').boundingBox()).height), // relevée, voir le rapport
    })
    const avant = await lire()
    console.log(`[2166-TRACE] avant ${JSON.stringify(avant)}`)
    await capturer(p, 'ACAL2166-trace-avant-premier-coin')

    // Un coin se touche là où la carte est VISIBLE sous le doigt (ni consigne, ni tiroir, ni bouton), loin du coin précédent.
    const poses = []
    const toucherLaCarte = async () => {
      const pt = await p.evaluate((deja) => {
        for (let y = innerHeight - 10; y > 0; y -= 8) {
          for (let x = 40; x < innerWidth - 40; x += 10) {
            const libre = [[0, 0], [-12, 0], [12, 0], [0, -8], [0, 8]].every(([dx, dy]) => document.elementFromPoint(x + dx, y + dy)?.classList.contains('maplibregl-canvas'))
            const aligne = deja.length === 2 && Math.abs((deja[1].x - deja[0].x) * (y - deja[0].y) - (deja[1].y - deja[0].y) * (x - deja[0].x)) < 2500
            if (libre && !aligne && deja.every((d) => Math.hypot(d.x - x, d.y - y) > 45)) return { x, y }
          }
        }
        return null
      }, poses)
      expect(pt, `coin ${poses.length + 1} : de la carte libre sous le doigt`).not.toBeNull()
      poses.push(pt)
      await p.touchscreen.tap(pt.x, pt.y)
    }
    await toucherLaCarte()
    await expect(barre, 'la barre du tracé arrive au premier coin').toBeVisible({ timeout: 30_000 })
    await images(p, 30)
    console.log(`[2166-TRACE] après, tout de suite ${JSON.stringify(await lire())}`)
    // L'en-tête dit « Modifications non enregistrées » un instant plus tard : on mesure l'écran STABLE, pas l'image d'avant.
    await expect(p.getByTestId('cal-barre-projet').getByText('Modifications non enregistrées')).toBeVisible({ timeout: 30_000 })
    await images(p, 30)
    const apres = await lire()
    console.log(`[2166-TRACE] après ${JSON.stringify(apres)}`)
    await capturer(p, 'ACAL2166-trace-apres-premier-coin')
    // Deux mesures : à l'ÉCRAN (ce que voit le commercial) et par rapport à la carte (la place réservée à la barre du tracé).
    // `soft` : l'étape reste ROUGE, mais le reste du geste est joué et mesuré.
    expect.soft(Math.abs(apres.consigne.y - avant.consigne.y), 'la consigne n’a pas bougé à l’écran (haut)').toBeLessThanOrEqual(1)
    expect.soft(Math.abs((apres.consigne.y - apres.carteHaut) - (avant.consigne.y - avant.carteHaut)), 'la consigne n’a pas bougé dans la carte').toBeLessThanOrEqual(1)
    const chevauche = Math.min(apres.barre.y + apres.barre.height, apres.consigne.y + apres.consigne.height) - Math.max(apres.barre.y, apres.consigne.y)
    expect(chevauche, 'barre et consigne ne se recouvrent pas').toBeLessThanOrEqual(0)

    // Le même geste sur un document DÉJÀ modifié (en-tête inchangé) : coin annulé puis reposé, seule la barre part et revient.
    await barre.tap()
    await expect(barre, 'coin annulé : la barre repart').toBeHidden({ timeout: 30_000 })
    await images(p, 30)
    const annule = await lire()
    poses.length = 0
    await toucherLaCarte()
    await expect(barre).toBeVisible({ timeout: 30_000 })
    await images(p, 30)
    const repose = await lire()
    console.log(`[2166-TRACE] annulé ${JSON.stringify(annule)}\n[2166-TRACE] reposé ${JSON.stringify(repose)}`)
    expect.soft(Math.abs(repose.consigne.y - annule.consigne.y), 'barre seule qui arrive : consigne en place à l’écran').toBeLessThanOrEqual(1)

    // Deuxième et troisième coins : « Terminer le tracé » s'active, donc les trois coins sont bien posés.
    await toucherLaCarte()
    await images(p, 20)
    expect.soft(Math.abs((await lire()).consigne.y - repose.consigne.y), 'deuxième coin : consigne toujours en place').toBeLessThanOrEqual(1)
    await toucherLaCarte()
    console.log(`[2166-TRACE] coins ${JSON.stringify(poses)}`)
    await expect(terminer, 'trois coins posés au doigt').toBeEnabled({ timeout: 30_000 })
    await expect(terminer, '« Terminer le tracé » visible').toBeVisible()
    // Les mesures « soft » ci-dessus ne lèvent pas : sans cette ligne, l'enregistrement écrirait PASS sur un test rouge.
    expect(test.info().errors.map((e) => String(e.message).split('\n')[0]), 'mesures de la consigne du tracé').toEqual([])
  } finally {
    await nettoyer(cal)
  }
})

etape('L73.2166-TRACE-BUREAU', ['ACAL2166'], async ({ page, context, suivi }) => {
  simulationAutoAttendue(suivi)
  await carteRefusee(context, suivi)
  const cal = await calepinageAvec('TRACEB', vierge())
  try {
    await ouvrirAtelier(page, cal.id, { expert: true, hydrate: false })
    await expect(page.locator('.cal-coque'), 'mode Expert').toHaveAttribute('data-expert', '1')
    const consigne = page.locator('#rp9-etat-vide')
    await expect(consigne).toBeVisible(T)
    await images(page, 30)
    const avant = await consigne.boundingBox()
    const pt = await page.evaluate(() => {
      for (let y = innerHeight - 40; y > 0; y -= 20) for (let x = 200; x < innerWidth - 200; x += 20) if (document.elementFromPoint(x, y)?.classList.contains('maplibregl-canvas')) return { x, y }
      return null
    })
    expect(pt).not.toBeNull()
    await page.mouse.click(pt.x, pt.y)
    await expect(page.locator('#rp9-undo-point'), 'la barre du tracé arrive').toBeVisible({ timeout: 30_000 })
    await expect(page.getByTestId('cal-barre-projet').getByText('Modifications non enregistrées')).toBeVisible({ timeout: 30_000 })
    await images(page, 30)
    const apres = await consigne.boundingBox()
    console.log(`[2166-TRACE-BUREAU] ${JSON.stringify({ avant, apres, barre: await page.locator('#rp9-undo-point').boundingBox() })}`)
    await capturer(page, 'ACAL2166-trace-bureau')
    expect(Math.abs(apres.y - avant.y), 'la consigne n’a pas bougé à l’écran').toBeLessThanOrEqual(1)
  } finally {
    await nettoyer(cal)
  }
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL2167 — « Voir » deux pans du même toit, en Expert, au bureau.
// ════════════════════════════════════════════════════════════════════════════
/** Ce que l'écran et le document vivant disent d'un pan. */
async function relever(page, id) {
  const doc = await docVivant(page)
  const z = pan(doc, id)
  return {
    actif: doc.activeAreaId, neededAuto: z?.neededAuto, neededPanels: z?.neededPanels, poses: z?.geometry?.panels?.length ?? null,
    champ: await page.locator('#rp9-need-input').inputValue(), note: (await page.locator('#rp9-need-note').innerText()).trim(),
    ligne: (await page.locator(`[data-area-row="${id}"] > span`).nth(1).innerText()).trim(),
  }
}

/** Le clic « Voir » de la liste des pans, puis l'attente du pan rendu. */
async function voir(page, id) {
  const b = page.locator(`#rp9-areas-list [data-area-select="${id}"]`)
  await b.click() // Playwright fait défiler et réessaie si la liste se redessine
  await expect(page.locator(`[data-area-row="${id}"]`), `pan ${id} actif`).toContainText('active')
  await attendreCarteImmobile(page)
  await images(page)
}

etape('L73.2167-AUTO', ['ACAL2167'], async ({ page, context, suivi }) => {
  simulationAutoAttendue(suivi)
  await carteRefusee(context, suivi)
  const cal = await calepinageAvec('AUTO', deuxPans())
  try {
    // Le pan A posé et enregistré ; le pan B, automatique, n'a encore aucune pose au document.
    await ouvrirAtelier(page, cal.id, { expert: true })
    const doc0 = await enregistrer(page, cal.id)
    expect(pan(doc0, 'z1')?.geometry?.panels?.length, 'pan A posé').toBeGreaterThan(0)
    expect(pan(doc0, 'z2')?.neededAuto, 'pan B automatique au départ').toBe(true)
    await ouvrirAtelier(page, cal.id, { expert: true })
    const journal = { B0: await relever(page, 'z2'), A0: await relever(page, 'z1') }

    await voir(page, 'z2')
    journal.B1 = await relever(page, 'z2')
    await page.locator('#rp9-areas-list').scrollIntoViewIfNeeded()
    await capturer(page, 'ACAL2167-auto-pan-regarde')
    await voir(page, 'z1')
    journal.B2 = await relever(page, 'z2')
    journal.A2 = await relever(page, 'z1')
    await page.locator('#rp9-areas-list').scrollIntoViewIfNeeded()
    await capturer(page, 'ACAL2167-auto-pan-quitte')
    await voir(page, 'z2')
    journal.B3 = await relever(page, 'z2')
    await voir(page, 'z1')
    for (const [k, v] of Object.entries(journal)) console.log(`[2167-AUTO] ${k} ${JSON.stringify(v)}`)

    for (const k of ['B0', 'B1', 'B2', 'B3', 'A0', 'A2']) expect(journal[k].neededAuto, `${k} : besoin automatique`).toBe(true)
    // D-ACAL-318 — le besoin d'un pan automatique ne passe plus de 0 à un nombre quand on quitte le pan.
    expect(journal.B2.neededPanels ?? 0, 'pan quitté : aucun nombre écrit sur un besoin automatique').toBe(journal.B0.neededPanels ?? 0)
    expect(journal.B2.poses, 'pan seulement regardé : aucune pose écrite').toBe(journal.B0.poses)
    expect(journal.B2.ligne, 'la ligne du pan B est celle d’avant').toBe(journal.B0.ligne)
    // La phrase d'aide sous le champ (`note`) n'est pas dans la promesse de la tâche : comparée à part, écart consigné.
    const sansNote = (r) => Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'note'))
    expect(sansNote(journal.A2), 'pan A inchangé par l’aller-retour').toEqual(sansNote(journal.A0))
    if (journal.A2.note !== journal.A0.note) console.log(`[2167-AUTO] phrase d'aide du pan A changée : « ${journal.A0.note} » → « ${journal.A2.note} »`)

    // Regarder n'est pas modifier : rien à enregistrer, et le document stocké est inchangé.
    await expect(page.getByTestId('cal-barre-projet').getByText(ENREGISTRE), 'regarder un pan ne modifie pas le document').toBeVisible(T)
    expect((await lireLayout(page.request, cal.id)).zones).toEqual(doc0.zones)
  } finally {
    await nettoyer(cal)
  }
})

etape('L73.2167-NEUF', ['ACAL2167'], async ({ page, context, suivi }) => {
  simulationAutoAttendue(suivi)
  await carteRefusee(context, suivi)
  const cal = await calepinageAvec('NEUF', deuxPans())
  try {
    // Premier passage, document jamais enregistré : « Voir » B, revenir sur A, PUIS enregistrer — le document stocké dit l'état des besoins.
    await ouvrirAtelier(page, cal.id, { expert: true })
    const premier = { B0: await relever(page, 'z2') }
    await voir(page, 'z2')
    premier.B1 = await relever(page, 'z2')
    await voir(page, 'z1')
    premier.B2 = await relever(page, 'z2')
    for (const [k, v] of Object.entries(premier)) console.log(`[2167-NEUF] ${k} ${JSON.stringify(v)}`)
    for (const k of ['B0', 'B1', 'B2']) expect(premier[k].neededAuto, `premier passage ${k} : besoin automatique`).toBe(true)
    // D-ACAL-318 (ouverte) : le NOMBRE du pan regardé est relevé, pas jugé ; c'est le MODE que la tâche promet.
    const doc = await enregistrer(page, cal.id)
    console.log(`[2167-NEUF] enregistré : ${JSON.stringify(doc.zones.map((z) => ({ id: z.id, neededAuto: z.neededAuto, neededPanels: z.neededPanels, poses: z.geometry?.panels?.length ?? null })))}`)
    for (const id of ['z1', 'z2']) expect(pan(doc, id)?.neededAuto, `document enregistré : pan ${id} automatique`).toBe(true)
    await page.waitForLoadState('networkidle') // les relectures qui suivent l'enregistrement finissent avant le nettoyage
    await page.goto('about:blank')
  } finally {
    await nettoyer(cal)
  }
})

etape('L73.2167-MAIN', ['ACAL2167'], async ({ page, context, suivi }) => {
  simulationAutoAttendue(suivi)
  await carteRefusee(context, suivi)
  const cal = await calepinageAvec('MAIN', deuxPans())
  try {
    await ouvrirAtelier(page, cal.id, { expert: true })
    await voir(page, 'z2')
    // Le geste : le nombre tapé dans « Panneaux à poser ».
    const champ = page.locator('#rp9-need-input')
    await expect(champ).toBeEnabled(T)
    await champ.fill('6')
    await champ.press('Tab')
    await expect.poll(async () => pan(await docVivant(page), 'z2').geometry?.panels?.length ?? 0, { ...T, message: '6 panneaux posés' }).toBe(6)
    const journal = { B1: await relever(page, 'z2') }
    await voir(page, 'z1')
    journal.A = await relever(page, 'z1')
    journal.B2 = await relever(page, 'z2')
    await voir(page, 'z2')
    journal.B3 = await relever(page, 'z2')
    await champ.scrollIntoViewIfNeeded()
    await capturer(page, 'ACAL2167-main-pan-revu')
    for (const [k, v] of Object.entries(journal)) console.log(`[2167-MAIN] ${k} ${JSON.stringify(v)}`)
    for (const k of ['B1', 'B2', 'B3']) {
      expect(journal[k].neededAuto, `${k} : besoin à la main`).toBe(false)
      expect(journal[k].neededPanels, `${k} : 6 panneaux voulus`).toBe(6)
      expect(journal[k].poses, `${k} : 6 panneaux posés`).toBe(6)
      expect(journal[k].ligne, `${k} : la liste dit 6 panneaux`).toMatch(/^6 panneaux/)
    }
    expect(journal.B3.champ, 'le champ relit le nombre fixé').toBe('6')
    expect(journal.A.neededAuto, 'l’autre pan reste automatique').toBe(true)

    const doc = await enregistrer(page, cal.id)
    expect(pan(doc, 'z2')).toMatchObject({ neededAuto: false, neededPanels: 6 })
    expect(pan(doc, 'z1').neededAuto).toBe(true)
    await ouvrirAtelier(page, cal.id, { expert: true })
    await voir(page, 'z1')
    await voir(page, 'z2')
    await expect(champ, 'rouvert et revu : toujours 6, à la main').toHaveValue('6')
    expect(await relever(page, 'z2')).toMatchObject({ neededAuto: false, neededPanels: 6, poses: 6 })
  } finally {
    await nettoyer(cal)
  }
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL2176 — « Montrer au client » d'un toucher depuis la barre à 390 × 844, sans ouvrir « Avancé » ; bureau inchangé.
// ════════════════════════════════════════════════════════════════════════════
etape('L73.2176-TEL', ['ACAL2176'], async ({ page, context, suivi, testInfo }) => {
  simulationAutoAttendue(suivi)
  const cal = await calepinageAvec('TEL', unPan())
  try {
    const { p } = await telephone(page, context, suivi, testInfo)
    await ouvrirAtelier(p, cal.id)
    const barre = p.getByTestId('cal-barre-projet')
    const lien = barre.getByTestId('cal-barre-montrer-client')
    await expect(p.locator('.cal-coque'), '« Avancé » fermé').not.toHaveAttribute('data-avance', '1')
    await expect(lien, 'le lien est dans la barre').toBeVisible()
    await expect(lien).toBeInViewport({ ratio: 1 })
    await expect(lien).toHaveAccessibleName('Montrer au client')
    const b = await lien.boundingBox()
    console.log(`[2176-TEL] lien ${JSON.stringify(b)} ; barre : ${(await barre.innerText()).replace(/\n/g, ' | ')}`)
    expect(Math.min(b.width, b.height), 'cible du doigt ≥ 44 px').toBeGreaterThanOrEqual(44)
    expect(await touchable(lien), 'rien ne recouvre le lien').toBe(true)
    await expect(barre.getByTestId('cal-barre-releve'), '« Relevé » reste dans la barre').toBeInViewport({ ratio: 1 })
    expect(await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'aucun défilement horizontal').toBeLessThanOrEqual(0)
    await capturer(p, 'ACAL2176-telephone-barre')
    const charges = []
    const t0 = Date.now()
    p.on('domcontentloaded', () => charges.push(['document', Date.now() - t0, p.url()]))
    p.on('framenavigated', (fr) => { if (fr === p.mainFrame()) charges.push(['navigation', Date.now() - t0, fr.url()]) })
    await lien.tap() // UN toucher
    await expect(p).toHaveURL(new RegExp(`/calepinage/${cal.id}/client$`))
    await expect(p.getByTestId('client-tuiles').or(p.getByTestId('client-scene')).or(p.getByTestId('client-projet')).first()).toBeVisible(T)
    await expect(p.getByTestId('client-retour-atelier'), 'la vue client est ouverte').toBeVisible(T)
    await expect(p.getByTestId('client-attente'), '3D prête').toHaveCount(0, { timeout: 240_000 })
    // La vue client se recharge une fois après le toucher (relevé) : l'écran jugé est celui qui RESTE, 3D dessinée et texte lisible.
    await expect.poll(() => p.evaluate(() => {
      const c = document.querySelector('canvas')?.getBoundingClientRect()
      return !!c && c.width > 200 && c.height > 200 && document.body.innerText.includes('Retour à l’atelier')
    }), { timeout: 60_000, message: 'vue client dessinée (3D et boutons)' }).toBe(true)
    await images(p, 30)
    await expect(p.getByTestId('client-retour-atelier')).toBeInViewport({ ratio: 1 })
    console.log(`[2176-TEL] chargements ${JSON.stringify(charges)}`)
    await capturer(p, 'ACAL2176-telephone-client')
  } finally {
    await nettoyer(cal)
  }
})

etape('L73.2176-BUREAU', ['ACAL2176'], async ({ page, context, suivi }) => {
  simulationAutoAttendue(suivi)
  await carteRefusee(context, suivi)
  const cal = await calepinageAvec('BUREAU', unPan())
  try {
    await ouvrirAtelier(page, cal.id)
    const barre = page.getByTestId('cal-barre-projet')
    const lien = barre.getByTestId('cal-barre-montrer-client')
    await expect(lien).toHaveCount(1)
    await expect(lien).toBeInViewport({ ratio: 1 })
    await expect(lien.locator('.cal-barre-entree-texte'), 'libellé écrit au bureau').toHaveText('Montrer au client')
    await expect(barre.locator('.cal-barre-entree'), 'une seule entrée de visite à la souris, comme avant').toHaveCount(1)
    await expect(barre.getByTestId('cal-barre-releve'), 'pas de « Relevé » à la souris').toHaveCount(0)
    expect(await touchable(lien)).toBe(true)
    console.log(`[2176-BUREAU] barre : ${(await barre.innerText()).replace(/\n/g, ' | ')}`)
    await capturer(page, 'ACAL2176-bureau-barre')
    await lien.click()
    await expect(page).toHaveURL(new RegExp(`/calepinage/${cal.id}/client$`))
    await expect(page.getByTestId('client-retour-atelier')).toBeVisible(T)
    // La vue finit de se charger AVANT le nettoyage : un document effacé sous la page répondrait 404.
    await expect(page.getByTestId('client-aide-geste'), '3D prête').toBeVisible({ timeout: 240_000 })
    await images(page)
    await capturer(page, 'ACAL2176-bureau-client')
  } finally {
    await nettoyer(cal)
  }
})
