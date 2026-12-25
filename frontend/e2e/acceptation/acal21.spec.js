// Preuves en direct ACAL, lane « cloud8-K » : un parcours par tâche, TOUTES les clauses « fini quand » de la tâche.
// Aides et gestes recopiés d'acal12 à acal15 (ces fichiers ne sont pas modifiés). Données propres, préfixe « cloud8-K »,
// retirées en test.afterAll (page du dossier fermée). Aucun réglage société n'est retiré.
//
// ACAL2150 — « un écart arrondi à zéro n'imprime aucune mention ».
//   C1 devis à écart nul : ni carte d'écart, ni documents, ni rapport ne portent de mention ................ P81.ACAL2150-ecart-arrondi-zero
//   C2 contre-cas : un écart non nul, lui, imprime sa mention (la recherche de mention n'est pas aveugle) .. même étape
// ACAL2158 — « virgule française, hypothèse de chaque colonne, point au-dessus du débit souhaité ».
//   C1 les phrases servies à l'écran écrivent les nombres avec la virgule ................................. P81.ACAL2158-phrases-pompage (jugée en dernier)
//   C2 la table des volumes dit l'hypothèse de chaque colonne (plat, PVGIS) .............................. même étape
//   C3 le rapport dit ce qu'il fait d'un point au-dessus du débit souhaité, nombres à virgule ............. même étape
// ACAL2159 — « le devis ne suppose aucun angle » (zone plate vide + modules sur surfaces de pose).
//   C1 toiture du devis : aucune inclinaison pour le pan vide, aucune supposition ......................... P81.ACAL2159-devis-champ-au-sol
//   C2 proposition PDF : aucune mention d'angle supposé ................................................... même étape
//   C3 étude horaire rangée au devis : l'inclinaison SAISIE du champ, pas une supposée .................... même étape
// ACAL2160 — « le refus renvoie à étape Toit, onglet Terrain (mode Expert) ».
//   C1 surface sans puissance de module, génération du devis : le refus renvoie, le renvoi mène au champ ... P81.ACAL2160-refus-devis
//   C2 optimisation refusée, atelier en Guidé : même renvoi, suivi jusqu'au champ ......................... P81.ACAL2160-refus-optimiser
//   C3 optimisation refusée, atelier déjà en Expert : le refus nomme étape, onglet et mode ................ P81.ACAL2160-refus-optimiser-expert
// ACAL2166 — « vignette hors ligne, montants sans kWh, titre sur deux lignes, consigne du tracé immobile » (+ piste du soleil).
//   C1 une photo gardée hors ligne montre sa vignette ..................................................... P81.ACAL2166-photo-hors-ligne
//   C2 la vue client dit où sont les montants, sans kWh ................................................... P81.ACAL2166-montants-vue-client
//   C3 la piste du soleil .................................................................................. P81.ACAL2166-piste-soleil
//   C4 le titre long tient sur deux lignes à 1100 px ...................................................... P81.ACAL2166-titre-1100
//   C5 la consigne du tracé ne bouge plus (Expert, téléphone puis bureau) ................................. P81.ACAL2166-consigne-trace-*
// ACAL2167 — « Voir un pan laisse son besoin automatique ; un besoin fixé à la main reste à la main ».
//   C1 pan automatique regardé puis quitté : reste automatique ............................................ P81.ACAL2167-voir-pan-auto, -pan-neuf
//   C2 besoin fixé à la main : reste à la main ............................................................ P81.ACAL2167-voir-pan-a-la-main
//   (Non affirmé : la valeur 0 -> 17 du besoin automatique, question D-ACAL-318 encore ouverte.)
// ACAL2173 — « 50 lignes en moins de 5 s, aucune lecture de liste ne met un calcul en file ».
//   C1 la simulation range l'onduleur retenu (50/50) ...................................................... P81.ACAL2173-liste-*
//   C2 page de 50 lignes servie en moins de 5 s (dans Django puis par HTTP) ............................... même étape
//   C3 aucun apply_async pendant la lecture ............................................................... même étape
//   C4 ancienne simulation sans la clé : repli une seule fois ............................................. même étape
//   C5 à l'écran, au bureau puis à 390 × 844 .............................................................. même étape
//   (La pile de revue de la recette n'existe pas ici : 50 calepinages propres, filtrés par q=.)
// ACAL2178 — « l'atelier juge l'onduleur du devis brouillon lié et le nomme à l'écran ».
//   C1 écart : la question est posée, « garder le devis » → l'atelier juge et nomme l'onduleur du devis ... P81.ACAL2178-garder-devis
//   C2 « garder le calepinage » → un seul devis, mis à jour, l'atelier et le devis nomment le même ........ P81.ACAL2178-garder-calepinage
//   C3 à l'ouverture, avant décision, l'écran ne dit pas « Devis à jour » ................................. P81.ACAL2178-ouverture
//   (La pompe, D-ACAL-322, est hors de la phrase « fini quand » : non jouée.)

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, expect } from '@playwright/test'
import { groupe } from './_oracles.js'
import { py, fermerDjangoApresTout } from './_django.js'
import { RACINE } from './_enregistrement.js'
import { API_DJANGO, assurerSessionPage, lireJson, textePdf, uniq } from '../helpers.js'

fermerDjangoApresTout()

test.describe('ACAL2166 et ACAL2167 — écrans du calepinage', () => {
// Acceptation en direct — groupe ACAL, quatorzième lot : l'atelier, l'outil de toit et le téléphone.
//  • ACAL2166 : cinq points d'écran, chacun son étape (photo hors ligne, montants sans kWh, piste du soleil, titre long
//    à 1100 px, consigne du tracé Expert au téléphone) ;
//  • ACAL2167 : « Voir » un pan ne change jamais le mode de son besoin (automatique, puis fixé à la main) ;
//  • ACAL2176 : « Montrer au client » d'un toucher à 390 × 844, et la barre du bureau.
// Moyens : gestes réels (souris, doigt, clavier, choix de fichier). Carte : montage ACAL377 d'acal10 (clé factice servie
// par `design-context`, imagerie MapTiler refusée 403, déclarée). `builderApi.serializeLayout()` et `map.project` ne
// servent qu'à LIRE le document vivant et les pixels, jamais à remplacer un geste. Données propres à chaque étape
// (lead + calepinage au shell Django, préfixe « cloud8-K »), nettoyées.

const etape = groupe('ACAL', ['ACAL2166', 'ACAL2167', 'ACAL2176'])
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
lead = Lead.objects.create(company=co, nom='cloud8-K ${tag} ${m}', ville='Casablanca', type_installation='residentiel', **kw)
lay = json.loads(${JSON.stringify(JSON.stringify(layout))})
c = Calepinage.objects.create(company=co, lead_id=lead.pk, titre=${JSON.stringify(titre ?? `cloud8-K ${tag} ${m}`)}, roof_layout=lay, layout_hash=layout_hash(lay))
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
  return { name: 'cloud8-k-toit.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(b64, 'base64') }
}

// ════════════════════════════════════════════════════════════════════════════
// ACAL2166 (1/5, ACAL1836) — relevé de visite, téléphone : une photo prise HORS LIGNE montre SA vignette « à envoyer »,
// la garde après rechargement de la page (relue sur l'appareil), puis part au retour du réseau.
// ════════════════════════════════════════════════════════════════════════════
etape('P81.ACAL2166-photo-hors-ligne', ['ACAL2166'], async ({ page, context, suivi, testInfo }) => {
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
    await capturer(p, 'P81-ACAL2166-photo-hors-ligne')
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
    await capturer(p, 'P81-ACAL2166-photo-envoyee')
  } finally {
    aNettoyer.push(cal)
  }
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL2166 (2/5, ACAL1837) — vue client SANS production : aucune tuile kWh, et l'écran dit où sont les montants,
// au bureau comme au téléphone. Lead sans facture : aucune conception, donc aucune production servie.
// ════════════════════════════════════════════════════════════════════════════
etape('P81.ACAL2166-montants-vue-client', ['ACAL2166'], async ({ page, context, suivi, testInfo }) => {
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
      await capturer(p, `P81-ACAL2166-montants-${nom}`)
    }
    await lire(page, 'bureau')
    const { p } = await telephone(page, context, suivi, testInfo)
    await lire(p, 'telephone')
  } finally {
    aNettoyer.push(cal)
  }
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL2166 (3/5, ACAL1838) — barre du soleil du bureau : bloc piste + repères de 50 px centré dans la barre, repères
// sous la piste sans la toucher, et la piste répond au clavier.
// ════════════════════════════════════════════════════════════════════════════
etape('P81.ACAL2166-piste-soleil', ['ACAL2166'], async ({ page, context, suivi }) => {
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
    await capturer(page, 'P81-ACAL2166-piste-soleil')
  } finally {
    aNettoyer.push(cal)
  }
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL2166 (4/5) — titre long à 1100 px : deux lignes au plus dans la barre, le titre entier au survol.
// ════════════════════════════════════════════════════════════════════════════
etape('P81.ACAL2166-titre-1100', ['ACAL2166'], async ({ page, context, suivi }) => {
  simulationAutoAttendue(suivi)
  await carteRefusee(context, suivi)
  const titre = `cloud8-K Villa de démonstration, toiture principale et extension du garage côté jardin, deuxième dossier ${marque()}`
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
    await capturer(page, 'P81-ACAL2166-titre-1100')
  } finally {
    aNettoyer.push(cal)
  }
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL2166 (5/5, ACAL1272) — tracé Expert à 390 × 844 : le premier coin fait apparaître la barre du tracé, la consigne
// ne bouge pas, et le deuxième coin se pose au doigt.
// ════════════════════════════════════════════════════════════════════════════
etape('P81.ACAL2166-consigne-trace-telephone', ['ACAL2166'], async ({ page, context, suivi, testInfo }) => {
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
    await capturer(p, 'P81-ACAL2166-trace-avant-premier-coin')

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
    await capturer(p, 'P81-ACAL2166-trace-apres-premier-coin')
    // Mesures relevées au fil du geste et jugées ensemble à la fin (le reste du geste est joué même si la consigne bouge).
    const bouge = []
    const noter = (ecart, quoi) => { if (ecart > 1) bouge.push(`${quoi} : ${ecart} px`) }
    // Deux mesures : à l'ÉCRAN (ce que voit le commercial) et par rapport à la carte (la place réservée à la barre du tracé).
    noter(Math.abs(apres.consigne.y - avant.consigne.y), 'la consigne n’a pas bougé à l’écran (haut)')
    noter(Math.abs((apres.consigne.y - apres.carteHaut) - (avant.consigne.y - avant.carteHaut)), 'la consigne n’a pas bougé dans la carte')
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
    noter(Math.abs(repose.consigne.y - annule.consigne.y), 'barre seule qui arrive : consigne en place à l’écran')

    // Deuxième et troisième coins : « Terminer le tracé » s'active, donc les trois coins sont bien posés.
    await toucherLaCarte()
    await images(p, 20)
    noter(Math.abs((await lire()).consigne.y - repose.consigne.y), 'deuxième coin : consigne toujours en place')
    await toucherLaCarte()
    console.log(`[2166-TRACE] coins ${JSON.stringify(poses)}`)
    await expect(terminer, 'trois coins posés au doigt').toBeEnabled({ timeout: 30_000 })
    await expect(terminer, '« Terminer le tracé » visible').toBeVisible()
    expect(bouge, 'la consigne du tracé ne bouge plus').toEqual([])
  } finally {
    aNettoyer.push(cal)
  }
})

etape('P81.ACAL2166-consigne-trace-bureau', ['ACAL2166'], async ({ page, context, suivi }) => {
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
    await capturer(page, 'P81-ACAL2166-trace-bureau')
    expect(Math.abs(apres.y - avant.y), 'la consigne n’a pas bougé à l’écran').toBeLessThanOrEqual(1)
  } finally {
    aNettoyer.push(cal)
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

etape('P81.ACAL2167-voir-pan-auto', ['ACAL2167'], async ({ page, context, suivi }) => {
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
    await capturer(page, 'P81-ACAL2167-auto-pan-regarde')
    await voir(page, 'z1')
    journal.B2 = await relever(page, 'z2')
    journal.A2 = await relever(page, 'z1')
    await page.locator('#rp9-areas-list').scrollIntoViewIfNeeded()
    await capturer(page, 'P81-ACAL2167-auto-pan-quitte')
    await voir(page, 'z2')
    journal.B3 = await relever(page, 'z2')
    await voir(page, 'z1')
    for (const [k, v] of Object.entries(journal)) console.log(`[2167-AUTO] ${k} ${JSON.stringify(v)}`)

    for (const k of ['B0', 'B1', 'B2', 'B3', 'A0', 'A2']) expect(journal[k].neededAuto, `${k} : besoin automatique`).toBe(true)
    // D-ACAL-318 — le besoin d'un pan automatique ne passe plus de 0 à un nombre quand on quitte le pan.
    expect(journal.B2.neededPanels ?? 0, 'pan quitté : aucun nombre écrit sur un besoin automatique').toBe(journal.B0.neededPanels ?? 0)
    expect(journal.B2.poses, 'pan seulement regardé : aucune pose écrite').toBe(journal.B0.poses)
    expect(journal.B2.ligne, 'la ligne du pan B est celle d’avant').toBe(journal.B0.ligne)
    if (journal.A2.note !== journal.A0.note) test.info().annotations.push({ type: 'observation', description: `note du pan A : « ${journal.A0.note} » puis « ${journal.A2.note} »` })
    expect({ ...journal.A2, note: undefined }, 'pan A inchangé par l’aller-retour').toEqual({ ...journal.A0, note: undefined })

    // Regarder n'est pas modifier : rien à enregistrer, et le document stocké est inchangé.
    await expect(page.getByTestId('cal-barre-projet').getByText(ENREGISTRE), 'regarder un pan ne modifie pas le document').toBeVisible(T)
    expect((await lireLayout(page.request, cal.id)).zones).toEqual(doc0.zones)
  } finally {
    aNettoyer.push(cal)
  }
})

etape('P81.ACAL2167-pan-neuf', ['ACAL2167'], async ({ page, context, suivi }) => {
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
    aNettoyer.push(cal)
  }
})

etape('P81.ACAL2167-voir-pan-a-la-main', ['ACAL2167'], async ({ page, context, suivi }) => {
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
    await capturer(page, 'P81-ACAL2167-main-pan-revu')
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
    aNettoyer.push(cal)
  }
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL2176 — « Montrer au client » d'un toucher depuis la barre à 390 × 844, sans ouvrir « Avancé » ; bureau inchangé.
// ════════════════════════════════════════════════════════════════════════════

const aNettoyer = []
test.afterAll(async () => { for (const c of aNettoyer.splice(0)) await nettoyer(c) })
})

test.describe('ACAL2159, ACAL2160 et ACAL2178 — devis et atelier', () => {
// Acceptation en direct — groupe ACAL, lot 73 « devis, lead, électrique » : ACAL2159, ACAL2160, ACAL2175, ACAL2177,
// ACAL2178. Chaque étape joue le parcours que la tâche promet, sur la vraie pile (serveur, tâches de fond, écran bâti).
// Moyens (aucun écran simulé) :
//  • Carte : montage ACAL377 (clé factice servie par `design-context`, imagerie MapTiler refusée 403, déclarée à
//    l'oracle) → l'atelier démarre sur son fond de repli LOCAL.
//  • Météo : le service d'ensoleillement de la pile rejoue une série FIGÉE ; aucune étape ne prouve un chiffre de
//    production, seulement des écrans, des phrases, des états et des égalités.
// Données propres à chaque étape (lead, matériel, calepinage posés au shell Django, préfixe `cloud8-K`), nettoyées.

const etape = groupe('ACAL', process.env.ACAL12_TACHES ? process.env.ACAL12_TACHES.split(',')
  : ['ACAL2159', 'ACAL2160', 'ACAL2175', 'ACAL2177', 'ACAL2178'])
test.describe.configure({ timeout: 900_000 })
test.use({ viewport: { width: 1440, height: 900 }, actionTimeout: 60_000 })

/** Bandeaux d'accueil déjà vus ; matériel annoncé suffisant (la machine d'essai ne bascule pas seule en bas de gamme). */
function sondes() {
  try { localStorage.setItem('taqinor-pwa-install-dismissed', '1') } catch { /* mode privé */ }
  try { localStorage.setItem('taqinor:welcome:seen:v1', '1') } catch { /* mode privé */ }
  Object.defineProperty(navigator, 'deviceMemory', { configurable: true, get: () => 16 })
  Object.defineProperty(navigator, 'hardwareConcurrency', { configurable: true, get: () => 8 })
}
test.beforeEach(async ({ page, context }) => {
  await context.addInitScript(sondes)
  await assurerSessionPage(page)
})

const CAL = `${API_DJANGO}/calepinage`
const T = { timeout: 120_000 }
const BUREAU = { width: 1440, height: 900 }
const TEL = { width: 390, height: 844 }
const marque = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`.toUpperCase()
const j = (o) => JSON.stringify(JSON.stringify(o)) // littéral Python relu par json.loads
const plat = (s) => String(s).replace(/[\s\u00a0\u202f]+/g, ' ').trim()

const CAPTURES = join(RACINE, 'docs/audits/acceptation/ACAL/captures')
async function capturer(page, nom, cible = null) {
  mkdirSync(CAPTURES, { recursive: true })
  if (cible) await cible.scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(CAPTURES, `${nom}.png`) })
}

// ───────────────────────────── données ─────────────────────────────
const PIN = { lat: 33.5731, lng: -7.5898 }
/** Champ au sol 40 m × 25 m (`exemples/champ_sol_sud.json`), sans aucun pan de toit. */
const champ = (extra = {}) => ({
  id: 'champ-1', kind: 'sol', label: 'Champ au sol', vertices: [[0, 0], [40, 0], [40, 25], [0, 25]],
  contourM: [[0, 0], [40, 0], [40, 25], [0, 25]], areaM2: 1000, moduleLongM: 2.384, moduleCourtM: 1.303, moduleWc: 710,
  tiltDeg: 20, rowAzimuthDeg: 180, engine: { modules: 24 }, ...extra,
})
const docSol = (surface = champ(), extra = {}) => ({
  version: 2, modePoseDeclare: 'sol', pin: PIN,
  outline: [[33.5731, -7.5898], [33.5731, -7.58935], [33.573325, -7.58935], [33.573325, -7.5898]],
  zones: [], poseSurfaces: [surface], scenario: 'reseau', ...extra,
})

/** Lead + matériel à fiche complète (module 710 Wc, trois onduleurs voisins) + calepinage, au shell Django. */
async function monter(tag, layout, { entree = true, lead = {}, versionDHier = false } = {}) {
  const m = marque()
  return py(`import json
from decimal import Decimal as D
from apps.crm.models import Lead
from apps.calepinage.models import Calepinage, CalepinageVersion
from apps.stock.models import FicheTechnique, Produit
from apps.ventes.domain.geometrie import layout_hash
co = U.objects.get(username='demo_admin').company
champs = dict(nom='cloud8-K ${tag} ${m}', ville='Casablanca', type_installation='residentiel', raccordement='triphase', facture_hiver=D('3000'))
champs.update(json.loads(${j(lead)}))
lead = Lead.objects.create(company=co, **champs)
def produit(nom, sku, **fiche):
    p = Produit.objects.create(company=co, nom=nom, sku=sku, prix_achat=D('999'), prix_vente=D('1500'), quantite_stock=50)
    FicheTechnique.objects.create(company=co, produit=p, **fiche)
    return p
mod = produit('Module cloud8-K 710 ${m}', 'C8BM-${m}', type_fiche='module', vmp_v=41.5, voc_v=49.6, isc_a=18.4, imp_a=17.1,
    pmax_wc=710.0, temp_coeff_voc_pct_c=-0.27, temp_coeff_pmax_pct_c=-0.35, longueur_mm=2384, largeur_mm=1303)
ond = {}
for cle, kw in (('A', 15.0), ('B', 15.1), ('C', 14.9)):
    ond[cle] = produit('Onduleur réseau cloud8-K %s %skW Triphasé ${m}' % (cle, kw), 'C8BO%s-${m}' % cle, type_fiche='onduleur', ond_n_mppt=2,
        ond_mppt_v_min=150.0, ond_mppt_v_max=800.0, ond_v_max_abs=1000.0, ond_i_max_mppt_a=40.0, ond_ac_kw=kw, ond_phases=3)
lay = json.loads(${j(layout)})
kw = {'roof_layout': lay, 'layout_hash': layout_hash(lay)} if lay else {}
if ${entree ? 'True' : 'False'}:
    kw['resultat'] = {'entree_electrique': {'module_produit': mod.pk, 'onduleur_produit': ond['A'].pk, 'temperature_min_c': -5.0,
        'temperature_max_c': 70.0, 'phases': 3}}
c = Calepinage.objects.create(company=co, lead_id=lead.pk, titre='cloud8-K ${tag} ${m}', **kw)
if ${versionDHier ? 'True' : 'False'}:
    v = CalepinageVersion.objects.create(company=co, calepinage=c, roof_layout=lay, layout_hash=kw.get('layout_hash', ''), libelle='Pose de la veille')
    CalepinageVersion.objects.filter(pk=v.pk).update(created_at=timezone.now() - datetime.timedelta(days=1, hours=2))
sortie({'id': c.pk, 'lead': lead.pk, 'module': mod.pk, 'marque': '${m}', 'onduleurs': {k: {'id': p.pk, 'nom': p.nom} for k, p in ond.items()}})`)
}

async function nettoyer(...cals) {
  const ids = cals.filter(Boolean)
  if (!ids.length) return
  await py(`from apps.crm.models import Client, Lead
from apps.calepinage.models import Calepinage
from apps.stock.models import FicheTechnique, Produit
from apps.ventes.models import Devis
leads = ${JSON.stringify(ids.map((c) => Number(c.lead)))}
for faire in (lambda: Calepinage.objects.filter(lead_id__in=leads).delete(), lambda: Devis.objects.filter(lead_id__in=leads).delete(),
              lambda: Lead.objects.filter(pk__in=leads).delete(),
              *[(lambda s=s: Client.objects.filter(nom__startswith='cloud8-K ', nom__endswith=' ' + s).delete()) for s in ${JSON.stringify(ids.map((c) => c.marque))}],
              *[(lambda s=s, m=m, k=k: m.filter(**{(k + 'sku__startswith'): 'C8B', (k + 'sku__endswith'): '-' + s}).delete())
                for s in ${JSON.stringify(ids.map((c) => c.marque))} for m, k in ((FicheTechnique.objects, 'produit__'), (Produit.objects, ''))]):
    try:
        faire()
    except Exception as e:
        print('nettoyage : %s' % str(e)[:200])
sortie(1)`)
}

/** Laisse la page finir ses lectures puis la quitte : ses données ne disparaissent pas sous elle au nettoyage. */
async function quitter(page) {
  await page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => {})
  await page.goto('about:blank').catch(() => {})
}

/** Réglage météo de la pile d'essai : le devis attend une production simulée, qui refuse sans ce choix de la société.
    Pose les seules clés VIDES . Un réglage posé reste en place (réglage partagé). */
const poserMeteo = () => py(`from apps.calepinage.models import ParametresCalepinage
co = U.objects.get(username='demo_admin').company
p = ParametresCalepinage.objects.filter(company=co).first() or ParametresCalepinage.objects.create(company=co)
sim = dict(p.simulation or {})
for cle, val in (('mode_meteo', 'pluriannuel'), ('fenetre_annees', '2020-2020')):
    if not (sim.get(cle) or {}).get('valeur'):
        sim[cle] = {'valeur': val, 'source': 'societe', 'reference': 'cloud8-K'}
p.simulation = sim
p.save(update_fields=['simulation'])
sortie(1)`)

const lireLayout = async (page, id) => (await lireJson(await page.request.get(`${CAL}/calepinages/${id}/layout/`, T), 'layout')).roof_layout

// ───────────────────────────── atelier ─────────────────────────────
/** Montage ACAL377 : clé carte factice servie par `design-context`, imagerie refusée (403, déclarée). */
async function carteRefusee(context, suivi) {
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    const reelle = await route.fetch()
    const corps = await reelle.json()
    corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-acal12', mapboxToken: null }
    await route.fulfill({ response: reelle, json: corps })
  })
  suivi.attendre(/api\.maptiler\.com/, 403)
  await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({
    status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}',
  }))
}

/** Ouvre l'atelier et attend la scène hydratée : l'état d'enregistrement (« Enregistré … ») ou le bouton actif. */
async function ouvrirAtelier(page, id, onglet = null) {
  await page.goto(`/calepinage/${id}${onglet ? `?onglet=${onglet}` : ''}`)
  await attendreAtelier(page)
}
async function attendreAtelier(page) {
  await expect(page.getByTestId('cal-barre-projet'), 'barre du projet affichée').toBeVisible({ timeout: 240_000 })
  await expect(page.locator('#rp9-status'), '`#rp9-status` n’est plus « Chargement… »').not.toHaveText(/^Chargement/, { timeout: 240_000 })
  await expect(page.getByRole('alert').filter({ hasText: 'clé MapTiler' }), 'jamais « Carte indisponible »').toHaveCount(0)
}

async function modeExpert(page) {
  if (await page.getByTestId('cal-mode-expert').isChecked()) return
  await page.getByTestId('cal-barre-projet').getByRole('button', { name: 'Expert' }).click()
  await expect(page.getByTestId('cal-mode-expert')).toBeChecked()
}

/** Le tiroir du bas (téléphone) replié cache le corps de l'étape : on l'agrandit par sa poignée, comme le vendeur. */
async function deplierTiroir(page) {
  const poignee = page.getByRole('button', { name: 'Agrandir ou réduire le panneau du bas' })
  if (!(await poignee.count()) || !(await poignee.isVisible())) return
  if ((await poignee.getAttribute('aria-expanded')) !== 'true') await poignee.click()
  await expect(poignee).toHaveAttribute('aria-expanded', 'true')
}

/** Clique « Générer le devis » (étape Documents) et rend la réponse FINALE du serveur. Un 409 `simulation_en_cours` n'en
    est pas une : la pose se simule d'abord et l'écran relance seul (D-ACAL-276) ; tout autre 409 est rendu à l'étape. */
async function genererDevis(page, id, suivi) {
  suivi.attendre(new RegExp(`/calepinages/${id}/generer-devis/`), 409)
  await page.getByTestId('cal-etape-documents').click()
  const bouton = page.getByTestId('cal-generer-devis')
  await expect(bouton, 'bouton « Générer le devis » offert').toBeEnabled({ timeout: 240_000 })
  const finale = page.waitForResponse(async (r) => {
    if (r.request().method() !== 'POST' || !r.url().includes(`/calepinages/${id}/generer-devis/`)) return false
    return !(r.status() === 409 && (await r.json().catch(() => ({}))).code === 'simulation_en_cours')
  }, { timeout: 300_000 })
  await poserMeteo() // réglage partagé : une autre session peut avoir retiré le sien depuis le début de l'étape
  await bouton.click()
  const r = await finale
  return { statut: r.status(), corps: await r.json().catch(() => ({})) }
}
/** La conception du lead se calcule en tâche de fond : le devis attend sa taille conseillée (le bandeau de l'atelier le dit). */
const attendreConception = (lead) => expect.poll(async () => (await py(`from apps.ventes.models import ConceptionLead
k = ConceptionLead.objects.filter(lead_id=${Number(lead)}, courante=True).order_by('-pk').first()
sortie({'n': k.pk if k else None})`)).n, { timeout: 300_000, intervals: [3000], message: 'conception du lead calculée' }).toBeTruthy()
const idDevis = (corps) => corps.devis?.id ?? corps.devis ?? corps.id

async function telechargerProposition(page, devisId) {
  const r = await page.request.get(`${API_DJANGO}/ventes/devis/${devisId}/proposal/`, { timeout: 240_000 })
  expect(r.status(), 'GET /proposal 200').toBe(200)
  const corps = await r.body()
  expect(corps.subarray(0, 4).toString(), 'un vrai PDF').toBe('%PDF')
  const texte = plat(await textePdf(corps))
  return texte
}

// ═════════════════════════════ ACAL2159 ═════════════════════════════
const ZONE_PLATE_VIDE = {
  id: 'z1', label: 'Toit plat', roofType: 'flat', obstacles: [], geometry: { count: 0, panels: [] },
  vertices: [[-7.5892, 33.5732], [-7.58909, 33.5732], [-7.58909, 33.57327], [-7.5892, 33.57327]],
}
const SUPPOSEE = /suppos[ée]e|supposition/i
const ANGLE_SUPPOSE = /Toit plat sans tables|inclinaison[^.\n]{0,60}suppos|\d+\s?°[^.\n]{0,40}suppos/i
const lireSuppositions = (devisId) => py(`from apps.ventes.models import Devis
d = Devis.objects.get(pk=${Number(devisId)})
p = d.etude_params or {}
h = p.get('etude_horaire') or {}
sortie({'reference': d.reference, 'toiture': p.get('toiture'), 'horaire': {k: h.get(k) for k in ('inclinaison_deg', 'azimut_deg', 'inclinaison_source')},
        'suppositions': (p.get('toiture') or {}).get('suppositions') if isinstance(p.get('toiture'), dict) else None,
        'journal': (p.get('journal_auto') or {}).get('alertes')})`)

etape('P81.ACAL2159-devis-champ-au-sol', ['ACAL2159'], async ({ page, context, suivi }) => {
  const c = await monter('ACAL2159', docSol(champ({ tiltDeg: 25 }), { zones: [ZONE_PLATE_VIDE] }))
  try {
    await poserMeteo()
    await attendreConception(c.lead)
    await carteRefusee(context, suivi)
    await ouvrirAtelier(page, c.id)
    const g = await genererDevis(page, c.id, suivi)
    expect(g.statut, `« Générer le devis » : 201 (${JSON.stringify(g.corps).slice(0, 400)})`).toBe(201)
    const devisId = idDevis(g.corps)
    expect(JSON.stringify(g.corps), 'réponse du serveur sans valeur supposée').not.toMatch(SUPPOSEE)
    // Le document porte toujours la zone plate VIDE et les modules au sol : c'est bien le cas de la tâche.
    const lay = await lireLayout(page, c.id)
    expect(lay.zones?.length, 'la zone plate vide est toujours au document').toBe(1)
    expect(lay.zones[0].geometry?.count ?? 0, 'aucun panneau dans la zone plate').toBe(0)
    expect(lay.poseSurfaces[0].engine.modules, 'modules posés au sol').toBeGreaterThan(0)
    await expect(page.locator('body')).toContainText('Voir le devis', T)
    expect(await page.locator('body').innerText(), 'carte de succès sans valeur supposée').not.toMatch(SUPPOSEE)
    const s = await lireSuppositions(devisId)
    // Lecture des hypothèses : l'éditeur du devis, puis le PDF remis au client.
    await page.goto(`/ventes/devis/${devisId}`)
    await expect(page.locator('body')).toContainText(s.reference, T)
    await page.waitForLoadState('networkidle')
    await capturer(page, 'P81-ACAL2159-devis')
    const ecran = await page.locator('body').innerText()
    const pdf = await telechargerProposition(page, devisId)
    console.log(`[cloud8-K] ${s.reference} : ${JSON.stringify({ toiture: s.toiture, horaire: s.horaire })}`)
    console.log(`[cloud8-K] PDF lu (${pdf.length} caractères) : ${pdf}`)
    expect(ecran, 'écran du devis sans angle supposé').not.toMatch(ANGLE_SUPPOSE)
    expect(pdf, 'PDF du devis sans angle supposé').not.toMatch(ANGLE_SUPPOSE)
    expect(pdf, 'PDF : jamais les 20° supposés').not.toMatch(/\b20\s?°/)
    // La toiture rangée au devis : ni 20°, ni phrase « Toit plat sans tables posées ».
    expect(s.toiture?.inclinaison_deg ?? null, 'toiture : aucune inclinaison supposée').toBeNull()
    expect(s.suppositions, 'toiture : aucune supposition').toBeNull()
    // L'étude horaire rangée au devis : l'inclinaison SAISIE du champ (25°), jamais une supposée.
    expect(s.horaire, 'étude horaire : l’inclinaison saisie du champ au sol, jamais une supposée').toEqual(
      expect.objectContaining({ inclinaison_deg: 25, inclinaison_source: expect.not.stringMatching(/suppos/) }))
  } finally { await quitter(page); aNettoyer.push(c) }
})

// ═════════════════════════════ ACAL2160 ═════════════════════════════
const PUISSANCE = 'Module — puissance (Wc)'
/** Suit le renvoi du refus : mode Expert, étape Toit, onglet Terrain ; rend le champ de puissance de la surface. */
async function suivreVersTerrain(page) {
  await modeExpert(page)
  await page.getByTestId('cal-etape-toit').click()
  await page.getByRole('tab', { name: 'Terrain', exact: true }).click()
  await expect(page.getByTestId('cal-terrain')).toBeVisible(T)
  const champPuissance = page.getByLabel(PUISSANCE)
  await expect(champPuissance, `« ${PUISSANCE} » est bien là où le refus l’envoie`).toBeVisible()
  return champPuissance
}

etape('P81.ACAL2160-refus-devis', ['ACAL2160'], async ({ page, context, suivi }) => {
  const sansPuissance = champ()
  delete sansPuissance.moduleWc
  const c = await monter('ACAL2160', docSol(sansPuissance), { entree: false })
  try {
    await carteRefusee(context, suivi)
    await ouvrirAtelier(page, c.id)
    const g = await genererDevis(page, c.id, suivi)
    expect(g.statut, `refus du serveur (${JSON.stringify(g.corps).slice(0, 400)})`).toBe(409)
    const refus = page.getByTestId('cal-devis-refus')
    await expect(refus).toBeVisible(T)
    const plus = page.getByTestId('cal-devis-refus-plus')
    if (await plus.count()) await plus.click()
    await expect(refus, 'le refus nomme l’étape, l’onglet et le mode').toContainText('étape Toit, onglet Terrain (mode Expert)')
    await expect(refus, 'le refus nomme le champ à remplir').toContainText(PUISSANCE)
    await capturer(page, 'P81-ACAL2160-refus-devis', refus)
    // Le renvoi, SUIVI : le champ est là, rempli puis enregistré ; le refus ne revient pas.
    const p = await suivreVersTerrain(page)
    await expect(p).toHaveValue('')
    await capturer(page, 'P81-ACAL2160-renvoi-suivi', p)
    await p.fill('710')
    await page.getByTestId('cal-terrain-calculer').click()
    await expect(page.getByTestId('cal-terrain-modules')).toHaveText(/\d/, T)
    await page.getByTestId('cal-terrain-enregistrer').click()
    await expect.poll(async () => (await lireLayout(page, c.id)).poseSurfaces?.[0]?.moduleWc, { timeout: 120_000, message: 'puissance enregistrée' }).toBe(710)
  } finally { await quitter(page); aNettoyer.push(c) }
})

etape('P81.ACAL2160-refus-optimiser', ['ACAL2160'], async ({ page, context, suivi }) => {
  // Champ sans puissance, matériel désigné : le balayage RÉEL (« Lancer ») puis « Appliquer l'optimum », en mode Guidé.
  const sansPuissance = champ()
  delete sansPuissance.moduleWc
  const c = await monter('ACAL2160O', docSol(sansPuissance))
  try {
    await poserMeteo()
    await carteRefusee(context, suivi)
    await ouvrirAtelier(page, c.id, 'optimiser')
    const panneau = page.getByTestId('acal469-panneau')
    await expect(panneau).toBeVisible(T)
    await expect(page.getByTestId('cal-mode-expert')).not.toBeChecked()
    await panneau.getByTestId('acal469-lancer').click()
    await expect(panneau.getByTestId('acal469-appliquer').or(panneau.getByTestId('acal469-refus')).first()).toBeVisible({ timeout: 400_000 })
    console.log(`[cloud8-K] panneau Optimiser : ${plat(await panneau.innerText())}`)
    await capturer(page, 'P81-ACAL2160-optimiser-balayage', panneau.getByTestId('acal469-appliquer').or(panneau.getByTestId('acal469-refus')).first())
    await panneau.getByTestId('acal469-appliquer').click()
    const message = page.getByTestId('acal469-message')
    await expect(message, 'l’optimum n’est pas appliqué, le champ manquant est nommé').toContainText(PUISSANCE)
    await expect(message, 'le refus nomme l’étape et l’onglet').toContainText('étape Toit, onglet « Terrain »')
    await expect(message, 'le refus nomme le mode').toContainText('« Expert »')
    await capturer(page, 'P81-ACAL2160-refus-optimiser', message)
    const p = await suivreVersTerrain(page)
    await expect(p).toHaveValue('')
    await capturer(page, 'P81-ACAL2160-optimiser-renvoi-suivi', p)
  } finally { await quitter(page); aNettoyer.push(c) }
})

etape('P81.ACAL2160-refus-optimiser-expert', ['ACAL2160'], async ({ page, context, suivi }) => {
  // Le même refus, l'atelier étant en mode Expert : la tâche promet que le refus nomme étape, onglet ET mode, sans réserve.
  const sansPuissance = champ()
  delete sansPuissance.moduleWc
  const c = await monter('ACAL2160E', docSol(sansPuissance))
  try {
    await poserMeteo()
    await carteRefusee(context, suivi)
    await ouvrirAtelier(page, c.id, 'optimiser')
    const panneau = page.getByTestId('acal469-panneau')
    await expect(panneau).toBeVisible(T)
    await modeExpert(page)
    await panneau.getByTestId('acal469-lancer').click()
    await expect(panneau.getByTestId('acal469-appliquer')).toBeVisible({ timeout: 400_000 })
    await panneau.getByTestId('acal469-appliquer').click()
    const message = page.getByTestId('acal469-message')
    await expect(message).toContainText(PUISSANCE)
    await expect(message, 'le refus nomme l’étape et l’onglet').toContainText('étape Toit, onglet « Terrain »')
    await capturer(page, 'P81-ACAL2160-refus-optimiser-expert', message)
    await expect(message, 'le refus nomme le mode').toContainText('Expert')
  } finally { await quitter(page); aNettoyer.push(c) }
})

async function ouvrirElectrique(page, id) {
  await ouvrirAtelier(page, id)
  await page.getByTestId('cal-etape-electrique').click()
  await deplierTiroir(page)
  await expect(page.getByTestId('cal-elec-onduleur')).toBeVisible(T)
}
const onduleursDuDevis = (lead) => py(`from apps.ventes.models import Devis
ds = list(Devis.objects.filter(lead_id=${Number(lead)}))
sortie({'devis': [{'id': d.pk, 'reference': d.reference, 'statut': d.statut,
  'onduleurs': [l.produit_id for l in d.lignes.all() if l.produit_id and 'nduleur' in (l.designation or '')]} for d in ds]})`)

/** Devis brouillon né avec l'onduleur A, puis onduleur B désigné dans l'atelier : l'écart, vu et dit à l'écran. */
async function creerEcart({ page, context, suivi }, c) {
  await poserMeteo()
  await attendreConception(c.lead)
  await carteRefusee(context, suivi)
  await ouvrirAtelier(page, c.id)
  const g = await genererDevis(page, c.id, suivi)
  expect(g.statut, `devis né (${JSON.stringify(g.corps).slice(0, 400)})`).toBe(201)
  const ne = await onduleursDuDevis(c.lead)
  expect(ne.devis.length).toBe(1)
  expect(ne.devis[0].statut).toBe('brouillon')
  expect(ne.devis[0].onduleurs, 'le devis porte l’onduleur A').toEqual([c.onduleurs.A.id])
  await ouvrirElectrique(page, c.id)
  const poste = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes(`/calepinages/${c.id}/entree-electrique/`), T)
  await page.locator('#cel-onduleur-choix').selectOption(String(c.onduleurs.B.id))
  expect((await poste).status()).toBeLessThan(300)
  await expect(page.getByTestId('cal-elec-onduleur').locator('.cel-choix-nom')).toHaveText(c.onduleurs.B.nom, T)
  // Personne ne gagne en silence : le devis porte toujours A.
  expect((await onduleursDuDevis(c.lead)).devis[0].onduleurs).toEqual([c.onduleurs.A.id])
  await page.getByTestId('cal-etape-documents').click()
  const question = page.getByTestId('cal-ecarts-devis')
  await expect(question).toContainText('Quel matériel garder ?', T)
  const ligne = page.getByTestId('cal-ecart-onduleur')
  await expect(ligne, 'l’élément du devis est montré').toContainText(c.onduleurs.A.nom)
  await expect(ligne, 'l’élément du calepinage est montré').toContainText(c.onduleurs.B.nom)
  await expect(question.getByRole('button', { name: 'Garder ce choix et mettre à jour' }), 'rien n’est décidé à sa place').toBeDisabled()
  return { devisId: ne.devis[0].id, reference: ne.devis[0].reference, question, ligne }
}
/** Le choix fait, l'étape Documents relit les écarts servis et ne pose plus la question. */
async function plusAucuneQuestion(page, id) {
  const lecture = page.waitForResponse((r) => r.url().includes(`/calepinages/${id}/ecarts-devis/`), T)
  await page.getByTestId('cal-etape-documents').click()
  expect((await (await lecture).json()).ecarts, 'plus aucun écart servi').toEqual([])
  await expect(page.getByTestId('cal-ecarts-devis')).toHaveCount(0)
}
async function choisir(page, id, { question, ligne }, cote) {
  await ligne.getByRole('radio', { name: cote }).check()
  const arbitre = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes(`/calepinages/${id}/arbitrer-devis/`), T)
  await question.getByRole('button', { name: 'Garder ce choix et mettre à jour' }).click()
  expect((await arbitre).status(), 'choix appliqué').toBe(200)
}

etape('P81.ACAL2178-garder-devis', ['ACAL2178'], async (o) => {
  const { page } = o
  const c = await monter('ACAL2178D', docSol())
  try {
    const e = await creerEcart(o, c)
    await capturer(page, 'P81-ACAL2178-question', e.question)
    await choisir(page, c.id, e, /garder le devis/)
    await ouvrirElectrique(page, c.id)
    await expect(page.getByTestId('cal-elec-onduleur').locator('.cel-choix-nom'), 'l’atelier juge et nomme l’onduleur du devis').toHaveText(c.onduleurs.A.nom, T)
    await capturer(page, 'P81-ACAL2178-garde-devis')
    await plusAucuneQuestion(page, c.id)
    const fin = await onduleursDuDevis(c.lead)
    expect(fin.devis.map((d) => d.id), 'un seul devis reste').toEqual([e.devisId])
    expect(fin.devis[0].onduleurs).toEqual([c.onduleurs.A.id])
  } finally { await quitter(page); aNettoyer.push(c) }
})

etape('P81.ACAL2178-garder-calepinage', ['ACAL2178'], async (o) => {
  const { page } = o
  const c = await monter('ACAL2178C', docSol())
  try {
    const e = await creerEcart(o, c)
    await choisir(page, c.id, e, /mettre à jour le devis/)
    const apercu = page.getByTestId('cal-devis-resync-apercu')
    await expect(apercu, 'l’aperçu dit ce qui change avant d’écrire').toBeVisible(T)
    await expect(apercu).toContainText(c.onduleurs.B.nom)
    await capturer(page, 'P81-ACAL2178-apercu-calepinage', apercu)
    const sync = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes(`/calepinages/${c.id}/sync-devis/`), T)
    await page.getByTestId('cal-devis-resync-confirmer').click()
    expect((await sync).status()).toBeLessThan(300)
    const fin = await onduleursDuDevis(c.lead)
    expect(fin.devis.map((d) => d.id), 'un seul devis reste').toEqual([e.devisId])
    expect(fin.devis[0].onduleurs, 'le devis porte l’onduleur gardé').toEqual([c.onduleurs.B.id])
    await ouvrirElectrique(page, c.id)
    await expect(page.getByTestId('cal-elec-onduleur').locator('.cel-choix-nom')).toHaveText(c.onduleurs.B.nom, T)
    await plusAucuneQuestion(page, c.id)
    await page.goto(`/ventes/devis/${e.devisId}`)
    await expect(page.locator('body'), 'l’écran du devis nomme l’onduleur gardé').toContainText(e.reference, T)
    await capturer(page, 'P81-ACAL2178-devis-mis-a-jour')
  } finally { await quitter(page); aNettoyer.push(c) }
})

etape('P81.ACAL2178-ouverture', ['ACAL2178'], async (o) => {
  // « When on ouvre l'atelier » : l'écart existe déjà ; l'étape Électrique, à l'ouverture, ne le tait pas.
  const { page } = o
  const c = await monter('ACAL2178O', docSol())
  try {
    await creerEcart(o, c)
    await ouvrirElectrique(page, c.id)
    await expect(page.getByTestId('cal-elec-onduleur').locator('.cel-choix-nom')).toHaveText(c.onduleurs.B.nom, T)
    const dit = page.getByText(/^Écart avec le devis — Onduleur/).filter({ visible: true })
    await expect(dit.first(), 'à l’ouverture, l’écran nomme l’onduleur jugé et celui du devis').toContainText(
      `Écart avec le devis — Onduleur : « ${c.onduleurs.B.nom} » désigné, « ${c.onduleurs.A.nom} » au devis `, T)
    await capturer(page, 'P81-ACAL2178-ouverture', dit.first())
    // Puis l'état POSÉ (recalcul de l'onduleur fini, sa puissance dite dans la barre), en rouvrant l'atelier.
    const barreProjet = page.getByTestId('cal-barre-projet')
    await expect(async () => {
      await ouvrirElectrique(page, c.id)
      await expect(barreProjet).toContainText('1 onduleur 15,1 kW', { timeout: 30_000 })
    }, 'le recalcul de l’onduleur finit').toPass({ timeout: 480_000 })
    await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {})
    const barre = plat(await barreProjet.innerText())
    console.log(`[cloud8-K] barre à l'ouverture : ${barre}`)
    await capturer(page, 'P81-ACAL2178-ouverture-barre')
    await expect(barreProjet, 'devis et calepinage diffèrent : la barre ne dit pas « Devis à jour »').not.toContainText('Devis à jour', { timeout: 30_000 })
  } finally { await quitter(page); aNettoyer.push(c) }
})


const aNettoyer = []
test.afterAll(async () => { for (const c of aNettoyer.splice(0)) await nettoyer(c) })
})

test.describe('ACAL2158 et ACAL2173 — pompage et liste', () => {
// Preuves en direct ACAL, lane « cloud8-K » (résultats, liste, paramètres, pompage).
//   ACAL2153 citations du profil de départ en français (écran des paramètres)
//   ACAL2158 phrases de l'étude de pompage et du rapport d'étude
//   ACAL2171 « N points électriques restent à régler » sous le chiffre (bureau et 390 × 844)
//   ACAL2173 liste : 50 lignes en moins de 5 s, aucune lecture ne met un calcul en file (bureau et 390 × 844)
//   ACAL2170 « Mois par mois » entier à 1440 × 900, sur un calepinage réellement simulé
// La série PVGIS de la pile est bouchonnée : aucun CHIFFRE de production n'est jugé, seulement phrases et états.

const etape = groupe('ACAL', ['ACAL2153', 'ACAL2158', 'ACAL2171', 'ACAL2173', 'ACAL2170'])
test.describe.configure({ timeout: 1_500_000 })
// La fenêtre de bienvenue de première visite (WelcomeMoment) n'est dans aucune tâche et intercepte les clics : dite « vue ».
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('taqinor:welcome:seen:v1', '1'))
  await assurerSessionPage(page)
})

const CAL = `${API_DJANGO}/calepinage`
const T = { timeout: 180_000 }
const J = JSON.stringify
const SOC = "U.objects.get(username='demo_admin').company"
const CAPTURES = join(RACINE, 'docs/audits/acceptation/ACAL/captures')
const capture = async (page, nom, options = {}) => {
  mkdirSync(CAPTURES, { recursive: true })
  await page.screenshot({ path: join(CAPTURES, `${nom}.png`), ...options })
}
const ecrire = (nom, texte) => {
  mkdirSync(CAPTURES, { recursive: true })
  writeFileSync(join(CAPTURES, nom), texte)
}

const PIN = { lat: 33.5731, lng: -7.5898 }
const PAN_A = [[-7.5899, 33.5732], [-7.5897, 33.5732], [-7.5897, 33.5730], [-7.5899, 33.5730]]
const COURBE24 = Array.from({ length: 24 }, (_, h) => (h >= 8 && h < 20 ? 0.75 : 0.25))
const docSud = (count) => ({
  version: 2,
  pin: PIN,
  modules: [{ id: 'm1', pmaxWc: 710 }],
  zones: [{
    id: 'z1', label: 'PAN-SUD', vertices: PAN_A, pitchDeg: 15, facingAzimuthDeg: 180,
    geometry: { count, azimuthDeg: 180.0, tiltDeg: 15.0, family: 'south', flush: true, moduleId: 'm1' },
  }],
  consumption: { methode: 'courbe', courbe24: COURBE24, source: { origine: 'saisie', saisi_le: '2026-11-21T08:00:00Z' } },
})

// ── Données (préfixe cloud8-K) ───────────────────────────────────────────────
async function calepinageAvec(tag, layout, marche = 'residentiel') {
  const m = uniq('c8c')
  return py(`import json
from decimal import Decimal as D
from apps.crm.models import Lead
from apps.calepinage.models import Calepinage
from apps.ventes.domain.geometrie import layout_hash
co = ${SOC}
lead = Lead.objects.create(company=co, nom='cloud8-K ${tag} ${m}', ville='Casablanca', type_installation='${marche}', facture_hiver=D('3000'))
lay = json.loads(${J(J(layout))})
c = Calepinage.objects.create(company=co, lead_id=lead.pk, titre='cloud8-K ${tag} ${m}', roof_layout=lay, layout_hash=layout_hash(lay))
sortie({'id': c.pk, 'lead': lead.pk})`)
}

async function nettoyer(...cals) {
  const liste = cals.filter(Boolean)
  if (!liste.length) return
  await py(`from apps.crm.models import Lead
from apps.calepinage.models import Calepinage
for c in Calepinage.objects.filter(pk__in=${J(liste.map((c) => Number(c.id)))}):
    try:
        c.delete()
    except Exception as e:
        print('suppression calepinage', e)
try:
    Lead.objects.filter(pk__in=${J(liste.map((c) => Number(c.lead)))}).delete()
except Exception as e:
    print('suppression lead', e)
sortie(1)`)
}

/** Module + onduleur RÉELS du catalogue désignés (patron acal8). */
async function designerMateriel(id) {
  const r = await py(`from apps.calepinage.models import Calepinage
from apps.calepinage.services.chaines import CHAMPS_MODULE, CHAMPS_ONDULEUR
from apps.calepinage.services.electrique import enregistrer_entree
from apps.stock.selectors import produits_par_type_fiche_qs
from apps.stock.selectors_fiche_technique import produits_modules_qs, specs_for_produit
c = Calepinage.objects.get(pk=${Number(id)})
def premier(qs, champs):
    # Les fiches semées (les plus anciennes) : les produits temporaires d'autres parcours disparaissent en route.
    for p in sorted(qs, key=lambda x: x.pk):
        if p.nom.lower().startswith('cloud'):
            continue
        s = specs_for_produit(p) or {}
        if all(s.get(cle) not in (None, '') for cle, _ in champs):
            return {'id': p.pk, 'nom': p.nom}
    return None
module = premier(produits_modules_qs(c.company), CHAMPS_MODULE)
onduleur = premier(produits_par_type_fiche_qs(c.company, 'onduleur'), CHAMPS_ONDULEUR)
if module and onduleur:
    enregistrer_entree(c, {'module_produit': module['id'], 'onduleur_produit': onduleur['id']}, user=U.objects.get(username='demo_admin'))
    # Le module du DOCUMENT désigne la même fiche (sinon « le module de ce pan ne figure plus dans le catalogue »).
    from apps.ventes.domain.geometrie import layout_hash
    c.refresh_from_db()
    lay = c.roof_layout
    # Même forme que l'atelier : identifiant « produit-<pk> » repris par le pan, cotes de la fiche.
    ident = 'produit-%d' % module['id']
    fiche = specs_for_produit(next(p for p in produits_modules_qs(c.company) if p.pk == module['id'])) or {}
    lay['modules'][0].update(id=ident, produitId=module['id'], libelle=module['nom'], source='fiche',
                             **{doc: None if fiche.get(cle) in (None, '') else float(fiche[cle]) for doc, cle in (
                                 ('longueurMm', 'longueur_mm'), ('largeurMm', 'largeur_mm'),
                                 ('epaisseurMm', 'epaisseur_mm'), ('poidsKg', 'poids_kg'))})
    for z in lay['zones']:
        z['geometry']['moduleId'] = ident
    c.roof_layout, c.layout_hash = lay, layout_hash(lay)
    c.save(update_fields=['roof_layout', 'layout_hash'])
sortie({'module': module, 'onduleur': onduleur})`)
  if (!r?.module || !r?.onduleur) throw new Error(`catalogue sans fiche module/onduleur complète : ${J(r)}`)
  return r
}


/** Carte refusée (réseau sortant fermé) : fond de repli, comme calepinage-mesures-hauteurs.spec.js. */
async function carteRefusee(context, suivi) {
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    const reelle = await route.fetch()
    const corps = await reelle.json()
    corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-c8c', mapboxToken: null }
    await route.fulfill({ response: reelle, json: corps })
  })
  suivi.attendre(/api\.maptiler\.com/, 403)
  await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({
    status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}',
  }))
}


// ════════════════════════════════════════════════════════════════════════════
// ACAL2153 — les citations affichées des réglages du profil de départ sont en français.
// ════════════════════════════════════════════════════════════════════════════
// Titres de pages publiées (noms propres d'une page, pas des phrases) retirés avant de chercher de l'anglais.
async function semerSiVide(id) {
  const r = await py(`from apps.calepinage.models import Calepinage, ParametresCalepinage
from apps.calepinage.services.simulation import simuler_calepinage, SimulationRefusee
from apps.calepinage.services.profil_depart import appliquer_profil
c = Calepinage.objects.get(pk=${Number(id)})
def essai():
    try:
        simuler_calepinage(Calepinage.objects.get(pk=c.pk), forcer=True)
        return None
    except SimulationRefusee as refus:
        return '%s : %s' % (getattr(refus, 'champ', ''), refus)
avant = essai()
poses = []
if avant:
    appliquer_profil(c.company, user=None)
    p = ParametresCalepinage.objects.filter(company=c.company).first() or ParametresCalepinage.objects.create(company=c.company)
    sim = dict(p.simulation or {})
    for cle, val in (('mode_meteo', 'pluriannuel'), ('fenetre_annees', '2020-2020')):
        if not (sim.get(cle) or {}).get('valeur'):
            sim[cle] = {'valeur': val, 'source': 'societe', 'reference': 'cloud8-K'}
            poses.append(cle)
    p.simulation = sim
    p.save(update_fields=['simulation'])
sortie({'avant': avant, 'apres': essai() if avant else None, 'poses': poses})`)
  if (r.avant) console.log(`[cloud8-K] simulation refusée d'abord (${r.avant}) ; réglages VIDES remplis (profil de départ${r.poses.length ? ` + ${r.poses.join(', ')}` : ''})`)
  return r
}

/** Calepinage complet : toit sud, matériel réel, simulation du service. */
async function calepinageSimule(tag, count = 8, marche = 'residentiel') {
  const cal = await calepinageAvec(tag, docSud(count), marche)
  await designerMateriel(cal.id)
  const r = await semerSiVide(cal.id)
  if (r.avant && r.apres) throw new Error(`simulation REFUSÉE même après le semis des vides : ${r.apres}`)
  if (!r.avant) console.log(`[cloud8-K] calepinage ${cal.id} simulé avec les réglages en place`)
  return cal
}

// ════════════════════════════════════════════════════════════════════════════
// ACAL2171 — simulation complète + points électriques à régler : une phrase et un bouton sous le chiffre.
const POINT_AU_DESSUS = 'à cette hauteur, elle débite davantage, c’est son point de fonctionnement'

/** Une pompe et un variateur cloud8-K avec courbe publiée et prix de vente. */
async function materielPompage() {
  const m = uniq('c8c')
  return py(`from decimal import Decimal as D
from apps.stock.models import Produit, Categorie
co = ${SOC}
ref = Produit.objects.filter(company=co, categorie__type_equipement='pompe').first()
def cat(type_eq):
    c = Categorie.objects.filter(company=co, type_equipement=type_eq).first()
    return c or Categorie.objects.create(company=co, nom='cloud8-K %s ${m}' % type_eq, type_equipement=type_eq)
pompe = Produit.objects.create(company=co, nom='cloud8-K pompe immergée ${m}', sku='C8C-P-${m}', categorie=cat('pompe'), pompe_kw=D('1.1'), tension_v=380,
    courbe_pompe={'debits_m3h': [0, 6, 12, 18, 24], 'hmt_m': [80, 72, 60, 42, 20]}, prix_vente=D('9000'))
var = Produit.objects.create(company=co, nom='cloud8-K variateur ${m}', sku='C8C-V-${m}', categorie=cat('variateur'), pompe_kw=D('1.5'), tension_v=380, prix_vente=D('5000'))
sortie({'pompe': pompe.pk, 'variateur': var.pk, 'nom_pompe': pompe.nom, 'nom_variateur': var.nom})`)
}

async function retirerProduits(ids) {
  await py(`from apps.stock.models import Produit
for p in Produit.objects.filter(pk__in=${J(ids)}):
    try:
        p.delete()
    except Exception as e:
        print('produit gardé', e)
sortie(1)`)
}

async function retenirVariante(id) {
  await py(`from apps.calepinage.models import Calepinage
from apps.calepinage.services.variantes import creer_variante, retenir_variante
c = Calepinage.objects.get(pk=${Number(id)})
v = creer_variante(c, nom='cloud8-K V1', roof_layout=c.roof_layout, resultat=c.resultat)
retenir_variante(v, user=U.objects.get(username='demo_admin'))
sortie(1)`)
}

const POINT_DECIMAL = /\d\.\d/

etape('P81.ACAL2158-phrases-pompage', ['ACAL2158'], async ({ page, context, suivi }) => {
  await carteRefusee(context, suivi)
  const materiel = await materielPompage()
  const cal = await calepinageSimule('2158', 8, 'agricole')
  try {
    await retenirVariante(cal.id)
    await page.goto(`/calepinage/${cal.id}?onglet=pompage`)
    const panneau = page.getByTestId('cal-pompage-panel')
    await expect(page.getByTestId('cal-pompage-form')).toBeVisible(T)
    const remplir = async (cle, v) => page.locator(`#cal-pompage-${cle}`).fill(String(v))
    await remplir('hmt_saisie', '45.5')
    await remplir('debit_souhaite_m3h', '10.5')
    await remplir('besoin_m3_jour', '60')
    await remplir('heures_pompage', '7')
    await remplir('volume_reservoir_m3', '80')
    await remplir('debit_exploitation_m3h', '12.5')
    await page.getByTestId('cal-pompage-calculer').click()
    await expect(page.getByTestId('cal-pompage-pompe')).toBeVisible(T)
    await expect(page.getByTestId('cal-pompage-volumes')).toBeVisible(T)
    const table = page.getByTestId('cal-pompage-volumes')
    for (const colonne of ['Mois', 'm³ (plat)', 'm³ (PVGIS)', 'Couverture']) await expect(table.locator('th', { hasText: colonne }).first()).toBeVisible()
    const hyp = page.getByTestId('lot69-hypotheses-colonnes')
    await expect(hyp).toBeVisible()
    await expect(hyp).toContainText('m³ (plat) : débit retenu à cette HMT × 7 h de pompage par jour, le même chaque jour de l’année.')
    await expect(hyp).toContainText('m³ (PVGIS) : production heure par heure sur les heures de soleil du site, mois par mois ; la couverture se lit sur cette colonne.')
    const texteEcran = (await panneau.innerText())
    ecrire('P81-ACAL2158-ecran.txt', texteEcran + '\n')
    const sansNoms = (t) => [materiel.nom_pompe, materiel.nom_variateur].reduce((s, n) => s.split(n).join(' '), t)
    const phrasesAPoint = sansNoms(texteEcran).split('\n').filter((l) => POINT_DECIMAL.test(l))
    console.log(`[ACAL2158] lignes de l'écran avec un point décimal : ${J(phrasesAPoint)}`)
    console.log(`[ACAL2158] pompe retenue : ${await page.getByTestId('cal-pompage-pompe').innerText()}`)
    console.log(`[ACAL2158] alerte forage : ${await page.getByTestId('cal-pompage-alerte-plafond_forage').allInnerTexts()}`)
    console.log(`[ACAL2158] « point au-dessus » présent à l'écran : ${texteEcran.includes(POINT_AU_DESSUS)}`)
    await capture(page, 'P81-ACAL2158-ecran', { fullPage: true })
    await hyp.scrollIntoViewIfNeeded()
    await capture(page, 'P81-ACAL2158-ecran-table')
    await expect(page.getByTestId('cal-pompage-alerte-plafond_forage')).toContainText('12,5 m³/h')

    // Le rapport d'étude, téléchargé par l'écran des documents.
    await page.goto(`/calepinage/${cal.id}?onglet=documents`)
    const bouton = page.getByRole('button', { name: 'Télécharger : Rapport d’étude' })
    await expect(bouton).toBeVisible(T)
    const attente = page.waitForResponse((x) => /rapport-etude\.pdf/.test(new URL(x.url()).pathname) && x.status() !== 202, T)
    await bouton.click()
    const reponse = await attente
    expect(reponse.status()).toBe(200)
    let octets = await reponse.body().catch(() => null)
    if (!octets?.length) octets = await (await page.request.get(`${CAL}/calepinages/${cal.id}/rapport-etude.pdf`, T)).body()
    expect(octets.subarray(0, 4).toString()).toBe('%PDF')
    const texte = (await textePdf(octets)).replace(/\s+/g, ' ')
    ecrire('P81-ACAL2158-rapport.txt', texte + '\n')
    const depart = texte.indexOf('Pompage')
    console.log(`[ACAL2158] extrait du rapport : ${texte.slice(Math.max(0, texte.indexOf('Débit souhaité') - 200), texte.indexOf('Débit souhaité') + 1800)} (début section ${depart})`)
    expect(texte).toContain('La pompe retenue est la plus petite pompe compatible')
    expect(texte).toContain(POINT_AU_DESSUS)
    expect(texte).toContain('45,5')
    expect(texte).toContain('10,5')
    expect(texte).not.toContain('45.5')
    expect(texte).not.toContain('10.5')
    await capture(page, 'P81-ACAL2158-documents')
    // Jugé en dernier : les clauses du rapport sont jouées même si l'écran porte encore un point décimal.
    expect(phrasesAPoint, 'virgule française à l’écran').toEqual([])
  } finally {
    aNettoyer.push(cal)
    aRetirer.push(materiel.pompe, materiel.variateur)
  }
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL2173 — 50 lignes simulées : page servie en moins de 5 s, aucune lecture ne met un calcul en file.
// ════════════════════════════════════════════════════════════════════════════
const JOURNAL_CELERY = '/tmp/claude-0/s/596478613946/scratchpad/celery-m1.log'
const lireJournal = () => (existsSync(JOURNAL_CELERY) ? readFileSync(JOURNAL_CELERY, 'utf8') : null)

async function cinquanteSimules() {
  const tag = uniq('c8cL')
  const modele = await calepinageSimule(`2173-${tag}-00`)
  const reste = await py(`import json, time
from decimal import Decimal as D
from apps.crm.models import Lead
from apps.calepinage.models import Calepinage
from apps.calepinage.services.electrique import enregistrer_entree
from apps.calepinage.services.simulation import simuler_calepinage
m = Calepinage.objects.get(pk=${modele.id})
entree = None
co = m.company
from apps.calepinage.services.chaines import CHAMPS_MODULE, CHAMPS_ONDULEUR
from apps.stock.selectors import produits_par_type_fiche_qs
from apps.stock.selectors_fiche_technique import produits_modules_qs, specs_for_produit
def premier(qs, champs):
    # Les fiches semées (les plus anciennes) : les produits temporaires d'autres parcours disparaissent en route.
    for p in sorted(qs, key=lambda x: x.pk):
        if p.nom.lower().startswith('cloud'):
            continue
        s = specs_for_produit(p) or {}
        if all(s.get(cle) not in (None, '') for cle, _ in champs):
            return p.pk
mod = premier(produits_modules_qs(co), CHAMPS_MODULE)
ond = premier(produits_par_type_fiche_qs(co, 'onduleur'), CHAMPS_ONDULEUR)
# Les réglages sont PARTAGÉS avec d'autres parcours qui les vident en parallèle : remis s'ils sont VIDES, avant chaque calcul.
from apps.calepinage.models import ParametresCalepinage
def garantir():
    p = ParametresCalepinage.objects.get(company=co)
    sim = dict(p.simulation or {})
    vides = [(k, v) for k, v in (('mode_meteo', 'pluriannuel'), ('fenetre_annees', '2020-2020')) if not (sim.get(k) or {}).get('valeur')]
    for k, v in vides:
        sim[k] = {'valeur': v, 'source': 'societe', 'reference': 'cloud8-K'}
    if vides:
        p.simulation = sim
        p.save(update_fields=['simulation'])
faits = []
debut = time.time()
for i in range(1, 50):
    lead = Lead.objects.create(company=co, nom='cloud8-K 2173-${tag}-%02d' % i, ville='Casablanca', type_installation='residentiel', facture_hiver=D('3000'))
    c = Calepinage.objects.create(company=co, lead_id=lead.pk, titre='cloud8-K 2173-${tag}-%02d' % i, roof_layout=m.roof_layout, layout_hash=m.layout_hash)
    enregistrer_entree(c, {'module_produit': mod, 'onduleur_produit': ond}, user=U.objects.get(username='demo_admin'))
    garantir()
    simuler_calepinage(Calepinage.objects.get(pk=c.pk), forcer=True)
    faits.append({'id': c.pk, 'lead': lead.pk})
sortie({'faits': faits, 'secondes': time.time() - debut})`)
  console.log(`[ACAL2173] 49 calepinages simulés en ${Math.round(reste.secondes)} s`)
  return { tag, cals: [modele, ...reste.faits] }
}

let lot2173 = null

async function jouer2173(page, suivi, variante) {
  lot2173 ??= await cinquanteSimules()
  const { tag, cals } = lot2173
  const ids = cals.map((c) => c.id)
  const ranges = await py(`from apps.calepinage.models import Calepinage
from apps.calepinage.services.devis_apercu import CLE_ONDULEUR_RETENU
cs = Calepinage.objects.filter(pk__in=${J(ids)})
sortie({'total': cs.count(), 'avec_cle': sum(1 for c in cs if CLE_ONDULEUR_RETENU in json.dumps(c.resultat or {}, default=str))})`)
  console.log(`[ACAL2173] ${ranges.total} simulés, ${ranges.avec_cle} portent l'onduleur retenu`)
  expect(ranges.avec_cle).toBe(50)

  // Lecture de la liste, page de 50 lignes : durée, appels de mise en file et aperçus de devis comptés.
  const mesure = await py(`import time
from unittest import mock
from celery.app.task import Task
from rest_framework.test import APIClient
from apps.calepinage.services import devis_apercu
cl = APIClient()
cl.force_authenticate(U.objects.get(username='demo_admin'))
files, apercus = [], []
vrai_async = Task.apply_async
vrai_apercu = devis_apercu.onduleur_du_devis
def noter_file(self, *a, **k):
    files.append(self.name)
    return vrai_async(self, *a, **k)
def noter_apercu(*a, **k):
    apercus.append(1)
    return vrai_apercu(*a, **k)
# Le chargement des routes d'un shell neuf n'est pas la lecture de la liste : fait avant de chronométrer.
from django.urls import get_resolver
get_resolver().url_patterns
durees = []
with mock.patch.object(Task, 'apply_async', noter_file), mock.patch.object(devis_apercu, 'onduleur_du_devis', noter_apercu):
    for essai in range(2):
        t = time.perf_counter()
        r = cl.get('/api/django/calepinage/calepinages/', {'page_size': 50, 'q': '2173-${tag}'}, HTTP_HOST='localhost')
        durees.append(round(time.perf_counter() - t, 3))
corps = r.json()
lignes = corps.get('results', corps) if isinstance(corps, dict) else corps
sortie({'statut': r.status_code, 'durees': durees, 'lignes': len(lignes), 'files': files, 'apercus': len(apercus),
        'cles': sorted(lignes[0].keys()) if lignes else []})`)
  console.log(`[ACAL2173] liste (Django, dans le processus) : ${J({ ...mesure, cles: undefined })}`)
  expect(mesure.statut).toBe(200)
  expect(mesure.lignes).toBe(50)
  expect(mesure.files, 'aucune mise en file').toEqual([])

  // Ancienne simulation (sans la clé rangée) : le repli sur l'aperçu se fait une fois, pas à chaque lecture.
  const repli = await py(`from unittest import mock
from rest_framework.test import APIClient
from apps.calepinage.models import Calepinage
from apps.calepinage.services import devis_apercu
def sans_cle(o):
    n = 0
    if isinstance(o, dict):
        if o.pop('onduleur_retenu', None) is not None:
            n += 1
        return n + sum(sans_cle(v) for v in o.values())
    return n + sum(sans_cle(v) for v in o) if isinstance(o, list) else n
c = Calepinage.objects.filter(company=${SOC}, titre__startswith='cloud8-K 2173-${tag}-').order_by('-pk').first()
import copy
origine = copy.deepcopy(c.resultat)
retirees = sans_cle(c.resultat)
c.save()
cl = APIClient()
cl.force_authenticate(U.objects.get(username='demo_admin'))
vrai = devis_apercu.onduleur_du_devis
lectures, statuts = [], []
def noter(*a, **k):
    lectures[-1] += 1
    return vrai(*a, **k)
with mock.patch.object(devis_apercu, 'onduleur_du_devis', noter):
    for essai in range(3):
        lectures.append(0)
        statuts.append(cl.get('/api/django/calepinage/calepinages/', {'page_size': 50, 'q': '2173-${tag}'}, HTTP_HOST='localhost').status_code)
c.resultat = origine
c.save()
sortie({'retirees': retirees, 'apercus_par_lecture': lectures, 'statuts': statuts})`)
  console.log(`[ACAL2173] ancienne simulation sans la clé : ${J(repli)}`)
  expect(repli.retirees).toBeGreaterThan(0)
  expect(repli.statuts).toEqual([200, 200, 200])
  expect(repli.apercus_par_lecture.slice(1), 'le repli ne se rejoue pas').toEqual([0, 0])

  // Par la vraie pile HTTP (gunicorn), avec le journal du worker avant / après.
  const avant = lireJournal()
  const t0 = Date.now()
  const http = await page.request.get(`${CAL}/calepinages/?page_size=50&q=2173-${tag}`, T)
  const dureeHttp = (Date.now() - t0) / 1000
  expect(http.status()).toBe(200)
  const lu = await http.json()
  expect((lu.results ?? lu).length).toBe(50)
  console.log(`[ACAL2173] HTTP ${dureeHttp} s pour 50 lignes`)
  expect(dureeHttp).toBeLessThan(5)
  expect(Math.max(...mesure.durees)).toBeLessThan(5)

  const debut = Date.now()
  await page.goto(`/calepinage?q=2173-${tag}`)
  await expect(page.getByTestId('liste-compteur')).toBeVisible(T)
  await expect(page.getByTestId('liste-compteur')).toContainText('50', T)
  await expect(page.getByText(`cloud8-K 2173-${tag}-`, { exact: false }).first()).toBeVisible(T)
  console.log(`[ACAL2173 ${variante}] écran : compteur « ${await page.getByTestId('liste-compteur').innerText()} » en ${(Date.now() - debut) / 1000} s ; signaux visibles : ${J(await page.locator('[data-testid^="cal-signal-"]').allInnerTexts().then((t) => [...new Set(t)].slice(0, 8)))}`)
  await capture(page, `P81-ACAL2173-${variante}`)
  // La mise en file est comptée plus haut (apply_async) ; le journal est relu une fois le réseau au repos.
  await page.waitForLoadState('networkidle')
  const apres = lireJournal()
  if (avant === null) console.log('[ACAL2173] journal celery absent')
  else {
    const neuf = apres.slice(avant.length)
    const recues = neuf.split('\n').filter((l) => /received|calepinage/i.test(l))
    console.log(`[ACAL2173 ${variante}] journal celery : ${avant.length} -> ${apres.length} octets ; lignes neuves « received » ou calepinage : ${J(recues.slice(0, 10))}`)
  }
}

etape('P81.ACAL2173-liste-bureau', ['ACAL2173'], async ({ page, suivi }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await jouer2173(page, suivi, 'BUREAU')
})

etape('P81.ACAL2173-liste-telephone', ['ACAL2173'], async ({ page, suivi }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await jouer2173(page, suivi, 'TEL')
})


const aNettoyer = []
const aRetirer = []
test.afterAll(async () => {
  for (const cal of aNettoyer.splice(0)) await nettoyer(cal)
  if (lot2173) await nettoyer(...lot2173.cals)
  if (aRetirer.length) await retirerProduits(aRetirer.splice(0))
})
})

test.describe('ACAL2150 — écart du devis', () => {
// Acceptation en direct — groupe ACAL, quinzième lot : preuves à l'écran de tâches construites au lot 69.
//  • ACAL2150 : un écart devis arrondi à 0,0 % ne porte aucune mention d'écart ;
//  • ACAL2163 / ACAL1917 : les deux cartes chiffrées de l'étape Panneaux à l'ouverture et au rechargement ;
//  • ACAL2146 : « Mettre à jour » un devis envoyé crée une version 2, l'envoyé ne bouge pas ;
//  • ACAL2152 : aucun mot d'insistance en majuscules dans les textes servis.
// Données propres (préfixe « cloud8-K »). PVGIS est bouchonné côté serveur : on n'asserte que des écrans, des phrases,
// des états et des égalités entre écrans. Les réglages météo de la société sont posés s'ils manquent et laissés.

const etape = groupe('ACAL', ['ACAL2150', 'ACAL2163', 'ACAL2146', 'ACAL1917', 'ACAL2152'])
test.describe.configure({ timeout: 900_000 })
test.use({ viewport: { width: 1440, height: 900 }, actionTimeout: 60_000 })

const CAL = `${API_DJANGO}/calepinage`
const T = { timeout: 120_000 }
const J = (x) => JSON.stringify(x)
const marque = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`.toUpperCase()
const aplat = (t) => String(t).replace(/[\s\u00a0\u202f]+/g, ' ').trim()
const DOSSIER = join(RACINE, 'docs/audits/acceptation/ACAL/captures')

async function capturer(page, nom, cible = null) {
  mkdirSync(DOSSIER, { recursive: true })
  if (cible) await cible.scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(DOSSIER, `${nom}.png`) })
}
const ecrireTexte = (nom, texte) => {
  mkdirSync(DOSSIER, { recursive: true })
  writeFileSync(join(DOSSIER, nom), texte)
}

test.beforeEach(async ({ page, context }) => {
  await context.addInitScript(() => {
    try { localStorage.setItem('taqinor-pwa-install-dismissed', '1') } catch { /* mode privé */ }
    try { localStorage.setItem('taqinor:welcome:seen:v1', '1') } catch { /* mode privé */ }
  })
  await assurerSessionPage(page)
})

/** Montage ACAL377 : clé carte factice, imagerie refusée (403, déclarée). */
async function carteRefusee(context, suivi) {
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    const reelle = await route.fetch()
    const corps = await reelle.json()
    corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-acal15', mapboxToken: null }
    await route.fulfill({ response: reelle, json: corps })
  })
  suivi.attendre(/api\.maptiler\.com/, 403)
  await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({
    status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}',
  }))
  // Réponses documentées : simulation automatique refusée ou déjà en cours (ACAL398, D-ACAL-276).
  suivi.attendre(/\/calepinages\/\d+\/simuler\//, 409)
}

// ───────────────────────────── données ─────────────────────────────
const PIN = { lat: 33.5731, lng: -7.5898 }
const PAN_A = [[-7.5899, 33.5732], [-7.5897, 33.5732], [-7.5897, 33.5730], [-7.5899, 33.5730]]
// Toit plat 12 m (est-ouest) × 8 m.
const PLAT = [[-7.5899, 33.5731], [-7.5897706, 33.5731], [-7.5897706, 33.5731721], [-7.5899, 33.5731721]]
const COURBE24 = Array.from({ length: 24 }, (_, h) => (h >= 8 && h < 20 ? 0.75 : 0.25))
const docSud = (count) => ({
  version: 2, pin: PIN, modules: [{ id: 'm1', pmaxWc: 710 }],
  zones: [{
    id: 'z1', label: 'PAN-SUD', vertices: PAN_A, pitchDeg: 15, facingAzimuthDeg: 180,
    geometry: { count, azimuthDeg: 180.0, tiltDeg: 15.0, family: 'south', flush: true, moduleId: 'm1' },
  }],
  consumption: { methode: 'courbe', courbe24: COURBE24, source: { origine: 'saisie', saisi_le: '2026-11-21T08:00:00Z' } },
})

/** Lead (factures hiver et été) + calepinage de la société de démonstration. */
async function calepinageAvec(tag, layout) {
  const m = marque()
  return py(`import json
from decimal import Decimal as D
from apps.crm.models import Lead
from apps.calepinage.models import Calepinage
from apps.ventes.domain.geometrie import layout_hash
co = U.objects.get(username='demo_admin').company
lead = Lead.objects.create(company=co, nom='cloud8-K ${tag} ${m}', ville='Casablanca', type_installation='residentiel',
    raccordement='triphase', facture_hiver=D('3000'), facture_ete=D('2400'), ete_differente=True, telephone='0600000000')
lay = json.loads(${J(J(layout))})
c = Calepinage.objects.create(company=co, lead_id=lead.pk, titre='cloud8-K ${tag} ${m}', roof_layout=lay, layout_hash=layout_hash(lay))
sortie({'id': c.pk, 'lead': lead.pk})`)
}

async function nettoyer(page, ...cals) {
  const ids = cals.filter(Boolean)
  if (!ids.length) return
  await page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => {})
  await page.goto('about:blank').catch(() => {})
  await py(`from apps.crm.models import Lead
from apps.calepinage.models import Calepinage
from apps.ventes.models import Devis
leads = ${J(ids.map((c) => Number(c.lead)))}
for faire in (lambda: Calepinage.objects.filter(lead_id__in=leads).delete(), lambda: Devis.objects.filter(lead_id__in=leads).delete(),
              lambda: Lead.objects.filter(pk__in=leads).delete()):
    try:
        faire()
    except Exception as e:
        print('nettoyage : %s' % str(e)[:200])
sortie(1)`)
}

/** Module + onduleur du catalogue de démonstration (jamais un produit « cloud8 »). */
async function designerMateriel(id, { hybride = false } = {}) {
  const r = await py(`from apps.calepinage.models import Calepinage
from apps.calepinage.services.chaines import CHAMPS_MODULE, CHAMPS_ONDULEUR
from apps.calepinage.services.electrique import enregistrer_entree
from apps.stock.selectors import produits_par_type_fiche_qs
from apps.stock.selectors_fiche_technique import produits_modules_qs, specs_for_produit
from apps.ventes.domain.geometrie import layout_hash
c = Calepinage.objects.get(pk=${Number(id)})
def premier(qs, champs, prefere='', hybride=False):
    lus = sorted(qs, key=lambda x: (prefere not in x.nom, x.pk))
    for p in lus:
        if getattr(p, 'is_archived', False) or not p.prix_vente:
            continue
        if p.nom.lower().startswith('cloud') or 'cloud8' in p.nom or ('hybride' in p.nom.lower()) != hybride:
            continue
        s = specs_for_produit(p) or {}
        if all(s.get(cle) not in (None, '') for cle, _ in champs):
            return {'id': p.pk, 'nom': p.nom}
    return None
module = premier(produits_modules_qs(c.company), CHAMPS_MODULE)
onduleur = premier(produits_par_type_fiche_qs(c.company, 'onduleur'), CHAMPS_ONDULEUR, ${hybride ? "'10kW Triphasé', True" : "'réseau Huawei 10kW Triphasé'"})
if module and onduleur:
    enregistrer_entree(c, {'module_produit': module['id'], 'onduleur_produit': onduleur['id']}, user=U.objects.get(username='demo_admin'))
    c.refresh_from_db()
    lay = c.roof_layout
    lay['modules'][0]['produitId'] = module['id']
    c.roof_layout, c.layout_hash = lay, layout_hash(lay)
    c.save(update_fields=['roof_layout', 'layout_hash'])
sortie({'module': module, 'onduleur': onduleur})`)
  expect(r?.module && r?.onduleur, `catalogue : ${J(r)}`).toBeTruthy()
  return r
}

/** Réglages société partagés : profil de départ et météo posés seulement s'ils manquent, jamais retirés. */
const poserReglages = () => py(`from apps.calepinage.models import ParametresCalepinage
from apps.calepinage.services.profil_depart import appliquer_profil
co = U.objects.get(username='demo_admin').company
appliquer_profil(co, user=None)
p = ParametresCalepinage.objects.filter(company=co).order_by('id').first() or ParametresCalepinage.objects.create(company=co)
sim = dict(p.simulation or {})
for cle, val in (('mode_meteo', 'pluriannuel'), ('fenetre_annees', '2020-2020')):
    if not (sim.get(cle) or {}).get('valeur'):
        sim[cle] = {'valeur': val, 'source': 'societe', 'reference': 'cloud8-K'}
ParametresCalepinage.objects.filter(pk=p.pk).update(simulation=sim)
sortie(1)`)

async function simuler(request, id, essai = 1) {
  await poserReglages()
  let r
  await expect.poll(async () => {
    r = await request.post(`${CAL}/calepinages/${id}/simuler/`, { ...T, data: { forcer: true } })
    return r.status()
  }, { timeout: 180_000, intervals: [3000] }).toBe(202)
  const accuse = await r.json()
  let job
  await expect.poll(async () => {
    job = await lireJson(await request.get(`${CAL}/moteur/resultat/${accuse.job_id}/`, T), 'job')
    return ['done', 'failed'].includes(job.statut)
  }, { timeout: 300_000, intervals: [2000] }).toBe(true)
  // Échec transitoire (verrous entre la simulation de fond et l'écriture du devis, pile chargée) : relancée, et dite.
  if (job.statut === 'failed' && essai < 3 && /erreur inattendue du serveur/.test(job.message_erreur ?? '')) {
    console.log(`[simulation] ${id} : échec serveur à l'essai ${essai}, relancée`)
    return simuler(request, id, essai + 1)
  }
  expect(job.statut, `simulation : ${J(job).slice(0, 600)}`).toBe('done')
  return resultat(request, id)
}
const resultat = async (request, id) => lireJson(await request.get(`${CAL}/calepinages/${id}/resultat/`, T), 'resultat')

// ───────────────────────────── atelier ─────────────────────────────
async function ouvrir(page, id, onglet = null, { expert = false } = {}) {
  await page.goto(`/calepinage/${id}?${onglet ? `onglet=${onglet}` : ''}${expert ? '&mode=expert' : ''}`)
  await expect(page.getByTestId('cal-barre-projet'), 'barre du projet').toBeVisible({ timeout: 240_000 })
  await expect(page.locator('#rp9-status'), 'atelier chargé').not.toHaveText(/^Chargement/, { timeout: 240_000 })
}

/** « Générer le devis » à l'étape Documents ; rend la réponse finale du serveur. */
async function genererDevis(page, cal, suivi) {
  suivi.attendre(new RegExp(`/calepinages/${cal.id}/generer-devis/`), 409)
  await expect.poll(async () => (await py(`from apps.ventes.models import ConceptionLead
k = ConceptionLead.objects.filter(lead_id=${Number(cal.lead)}, courante=True).order_by('-pk').first()
sortie({'n': k.pk if k else None})`)).n, { timeout: 300_000, intervals: [3000], message: 'conception du lead calculée' }).toBeTruthy()
  await page.getByTestId('cal-etape-documents').click()
  const bouton = page.getByTestId('cal-generer-devis')
  await expect(bouton).toBeEnabled({ timeout: 240_000 })
  const finale = page.waitForResponse(async (r) => {
    if (r.request().method() !== 'POST' || !r.url().includes(`/calepinages/${cal.id}/generer-devis/`)) return false
    return !(r.status() === 409 && ['simulation_en_cours', 'idempotency_en_cours'].includes((await r.json().catch(() => ({}))).code))
  }, { timeout: 300_000 })
  await bouton.click()
  const r = await finale
  const corps = await r.json().catch(() => ({}))
  expect(r.status(), `générer le devis → ${J(corps).slice(0, 700)}`).toBeLessThan(300)
  return corps.devis?.id ?? corps.devis ?? corps.id
}

const devisEnBase = (id) => py(`from apps.ventes.models import Devis
d = Devis.objects.get(pk=${Number(id)})
sortie({'id': d.pk, 'ref': d.reference, 'statut': d.statut, 'version': d.version, 'ttc': str(d.total_ttc),
        'lignes': [[l.designation, str(l.quantite), str(l.prix_unitaire)] for l in d.lignes.all().order_by('pk')]})`)

// ───────────────────────────── ACAL2150 ─────────────────────────────
const FAUSSE_MENTION = /écart (de )?[-+−]?\s?0([,.]0+)?\s*%|étude technique : [-+−]?\s?0([,.]0+)?\s*%|Deux chiffres/i

etape('P81.ACAL2150-ecart-arrondi-zero', ['ACAL2150'], async ({ page, context, suivi }) => {
  await carteRefusee(context, suivi)
  const cal = await calepinageAvec('2150', docSud(8))
  try {
    await designerMateriel(cal.id)
    await simuler(page.request, cal.id)
    await ouvrir(page, cal.id)
    const devisId = await genererDevis(page, cal, suivi)
    let res = await simuler(page.request, cal.id)
    console.log(`[2150] devis ${devisId} ; servi à l'identique : ${J(res.ecart_devis)} motif=« ${res.ecart_devis_motif} »`)
    expect(res.ecart_devis, `écart servi (motif « ${res.ecart_devis_motif} »)`).toBeTruthy()

    console.log(`[2150] devis lié après génération : ${J(res.conception?.devis_lie)} ; pose ${J(res.pose)?.slice(0, 200)} ; désignations ${J(res.conception?.designations)?.slice(0, 500)}`)
    // Le devis ENVOYÉ (vraie route du lien client) : le cas où la comparaison reste à l'écran.
    const csrf = (await page.context().cookies()).find((c) => c.name === 'csrftoken')?.value
    const envoi = await page.request.post(`${API_DJANGO}/ventes/devis/${devisId}/share-link/`, { ...T, headers: csrf ? { 'X-CSRFToken': csrf } : {}, data: { envoi: true } })
    expect(envoi.status()).toBeLessThan(300)
    expect((await devisEnBase(devisId)).statut).toBe('envoye')
    const p50 = res.ecart_devis.p50_calepinage_kwh
    /** Pose la production du devis (préparation de donnée : étude rangée) pour atteindre un écart choisi. */
    const poserProduction = async (kwh) => py(`from apps.ventes.models import Devis
d = Devis.objects.get(pk=${Number(devisId)})
ep = dict(d.etude_params or {})
vu = []
for cle in ('etude_horaire', 'etude_horaire_sans'):
    bloc = ep.get(cle)
    if isinstance(bloc, dict) and isinstance(bloc.get('annuel'), dict) and 'production_kwh' in bloc['annuel']:
        bloc['annuel']['production_kwh'] = ${kwh}
        vu.append(cle)
d.etude_params = ep
d.save(update_fields=['etude_params'])
sortie(vu)`)

    const relever = async (nom) => {
      await ouvrir(page, cal.id)
      await page.getByTestId('cal-etape-resultats').click()
      const zone = page.locator('[data-zone="etape-resultats"]')
      await expect(zone).toContainText(/Production la première année[\s\S]*devis/i, T)
      for (const resume of await zone.locator('details > summary').all()) {
        if (await resume.isVisible()) await resume.click()
      }
      await page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => {})
      const texte = aplat(await zone.innerText())
      const ligne = zone.getByText(/Le devis annonce|envoyé le|porte le même chiffre|Le devis envoyé/).filter({ visible: true }).first()
      await capturer(page, nom, await ligne.count() ? ligne : null)
      console.log(`[2150 ${nom}] ${J(texte.match(/[^.]{0,120}([Dd]evis|écart)[^.]{0,120}/g))}`)
      ecrireTexte(`${nom}.txt`, texte)
      return texte
    }
    const economie = async (nom) => {
      await ouvrir(page, cal.id, 'economie', { expert: true })
      await expect(page.getByTestId('calx289-bloc')).toBeVisible(T)
      await page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => {})
      const texte = aplat(await page.locator('body').innerText())
      await capturer(page, nom, page.getByTestId('calx289-indicateurs'))
      console.log(`[2150 ${nom}] ${J(texte.match(/[^.]{0,100}(méthode du devis|écart)[^.]{0,100}/g))}`)
      return texte
    }

    // Cas 1 : écart non nul mais arrondi à 0,0 (production du devis à 0,02 % du P50).
    const vus = await poserProduction(Math.round(p50 * 1.0002 * 10) / 10)
    res = await resultat(page.request, cal.id)
    console.log(`[2150] clés posées ${J(vus)} ; servi : ${J(res.ecart_devis)}`)
    expect(res.ecart_devis.production_devis_kwh).not.toBe(p50)
    expect(res.ecart_devis.ecart_pct).toBe(0)
    expect(res.ecart_devis.mention, 'aucune mention servie').toBe('')
    const texte = await relever('P81-ACAL2150-ecran-zero')
    expect(texte).toContain('identique à l’étude technique')
    expect(texte, 'aucune mention d’écart à l’écran (Résultats)').not.toMatch(FAUSSE_MENTION)
    expect(await economie('P81-ACAL2150-economie-zero'), 'aucune mention d’écart (Économie)').not.toMatch(FAUSSE_MENTION)

    // Contre-cas : un devis dont la production diffère affiche l'écart et sa mention.
    await poserProduction(Math.round(p50 * 1.08))
    res = await resultat(page.request, cal.id)
    console.log(`[2150] contre-cas servi : ${J(res.ecart_devis)}`)
    expect(res.ecart_devis.ecart_pct).not.toBe(0)
    expect(res.ecart_devis.mention).toContain('Deux chiffres')
    const autre = await relever('P81-ACAL2150-ecran-contre-cas')
    const eco = await economie('P81-ACAL2150-economie-contre-cas')
    expect(`${autre} ${eco}`).toMatch(/7,4\s?%/)

    // Rapport d'étude : aucune mention d'écart quand il s'arrondit à zéro.
    await poserProduction(Math.round(p50 * 1.0002 * 10) / 10)
    await ouvrir(page, cal.id)
    await page.getByTestId('cal-etape-documents').click()
    const bouton = page.getByTestId('cal-docs-telecharger-rapport_etude')
    await expect(bouton).toBeEnabled({ timeout: 120_000 })
    const attendu = page.waitForEvent('download', { timeout: 300_000 })
    await bouton.click()
    const fichier = await attendu
    const octets = readFileSync(await fichier.path())
    expect(octets.subarray(0, 4).toString('latin1')).toBe('%PDF')
    const pdf = aplat(await textePdf(octets))
    ecrireTexte('P81-ACAL2150-rapport.txt', `${pdf}\n`)
    await capturer(page, 'P81-ACAL2150-documents', bouton)
    console.log(`[2150 rapport] ${J(pdf.match(/.{0,100}(devis|écart).{0,120}/gi)?.slice(0, 12))}`)
    expect(pdf, 'rapport : aucune mention d’écart').not.toMatch(/Deux chiffres|écart (de )?[-+−]?0([,.]0+)?\s*%/i)
  } finally {
    aNettoyer.push(cal)
  }
})

// ──────────────────────── ACAL2163 / ACAL1917 ───────────────────────

const aNettoyer = []
test.afterAll(async ({ browser }) => {
  const page = await browser.newPage()
  try { for (const c of aNettoyer.splice(0)) await nettoyer(page, c) } finally { await page.close() }
})
})
