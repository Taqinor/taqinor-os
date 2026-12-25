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

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { test, expect } from '@playwright/test'
import { groupe } from './_oracles.js'
import { py, fermerDjangoApresTout } from './_django.js'
import { RACINE } from './_enregistrement.js'
import { API_DJANGO, assurerSessionPage, lireJson, textePdf } from '../helpers.js'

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
