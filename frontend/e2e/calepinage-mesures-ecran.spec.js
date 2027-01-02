// ACAL385 — Mesures de l'atelier Calepinage, avec cliquet sur une base committée.
// Mesure : (a) contrôles visibles au premier écran, (b) tailles de texte
// distinctes, (c) cibles interactives < 44 px, (d) gestes lead -> production.
// `CAL_MESURES_ECRIRE=1` écrit calepinage-mesures-ecran.baseline.json ; sinon
// la spec échoue si une mesure dépasse la base (la base ne remonte qu'à la main).
// Sans base committée la spec est rouge (voulu : test rouge d'abord).
import { expect } from '@playwright/test'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { execSync } from 'node:child_process'
import { testSessionFraiche as test, uniq, API_DJANGO, lireJson, telephoneMobileUnique, sondeCarte, poserToitParApi, repondreEnModifiant, allerSansInterruption } from './helpers'

const here = dirname(fileURLToPath(import.meta.url))
const BASE = join(here, 'calepinage-mesures-ecran.baseline.json')
const ECRIRE = process.env.CAL_MESURES_ECRIRE === '1'
// ACAL1286/ACAL1293 — plafond de la MAQUETTE V2 (maquettes-v2/Main.dc.html, étape Toit en guidé ; D-ACAL-233 : la v2 fait foi),
// compté par `mesurerPremierEcran` : 35 contrôles au 15/12/2026. Constante figée, jamais relue sur l'écran réel ni de la base
// (la base est un cliquet qui ne peut que descendre ; elle ne doit pas non plus rester au-dessus de la maquette).
// Le cas hors série « le plafond est bien celui de la v2 » rend la maquette en file:// et recompte avec la même règle.
// Tailles de texte distinctes : la v2 en mesure 7 (la v1, 5), valeur mesurée sur la maquette v2 qui fait foi. D-ACAL-244 ne vise que
// les tailles de FICHIERS, de fonctions et de pages : elle ne retire pas ce critère.
const PLAFOND_MAQUETTE = { controles: 35, tailles_texte: 7 }
const MAQUETTE_V2 = join(here, '../../docs/audits/l5-calepinage/maquettes-v2/Main.dc.html')
// ACAL1293 — contrôles visibles de l'étape Toit guidée SANS pendant dans la v2 : clé (libellé normalisé) -> tâche qui l'a décidé.
const SANS_PENDANT_V2 = { 'montrer au client': 'ACAL1809' }
// ACAL1293 — contrôles RENOMMÉS du produit : nom lu sur l'écran -> nom du MÊME contrôle dans la v2 (rejeu 41 : « renommés : Calepinages,
// Ajouter un pan »). Ce n'est pas une exception : le pendant nommé ici doit exister dans la v2, sinon le contrôle redevient une faute.
const RENOMMES_V2 = { 'calepinages': 'retour aux calepinages', 'ajouter un pan': 'tracer un pan' }
// Contrôles de l'écran sans pendant dans la v2 : ni le même nom, ni le nom de la correspondance RENOMMES_V2, ni la liste nommée.
function controlesSansPendant(reels, pendants) {
  return reels.filter((nom) => !pendants.has(RENOMMES_V2[nom] ?? nom) && !(nom in SANS_PENDANT_V2))
}
const CLES = ['controles_visibles', 'tailles_texte_distinctes', 'cibles_sous_44px', 'gestes_lead_production']
// D-ACAL-291 (ratifiée par le fondateur le 19/12/2026) : la base relevée — dont Panneaux 7 → 15 et Électrique 16 → 18, contrôles
// ajoutés fin novembre — est la LIMITE et ne peut que BAISSER ; elle ne remonte jamais sans son accord. Les hausses non ratifiées
// (Résultats 10 → 34) restent refusées ; tailles de texte : 7, accord du fondateur du 20/12/2026 (D-ACAL-306). Constante figée : seule une baisse de la base ne la touche pas.
const LIMITE_RATIFIEE = {
  controles_visibles: 34, tailles_texte_distinctes: 7, cibles_sous_44px: 7, gestes_lead_production: 7,
  controles_premier_ecran: 34,
  par_etape: { toit: 11, panneaux: 15, electrique: 18, resultats: 10, documents: 28 },
}
// Écarts de la base committée à la limite ratifiée (sans pile) : une ligne par grandeur au-dessus, ou absente.
function ecartsLimiteRatifiee(base) {
  const ecarts = []
  const borne = (nom, v, max) => {
    if (!(v <= max)) ecarts.push(`${nom} : ${v} dépasse la limite ratifiée ${max} (D-ACAL-291 : la base ne remonte pas sans l’accord du fondateur)`)
  }
  for (const cle of CLES) borne(cle, base[cle], LIMITE_RATIFIEE[cle])
  borne('controles_premier_ecran', base.mode_guide?.controles_premier_ecran, LIMITE_RATIFIEE.controles_premier_ecran)
  for (const [etape, max] of Object.entries(LIMITE_RATIFIEE.par_etape)) {
    borne(`étape « ${etape} » controles_panneau`, base.mode_guide?.par_etape?.[etape]?.controles_panneau, max)
  }
  return ecarts
}
// Valeurs mesurées SOUS la base (récursif, mêmes clés) : la base peut baisser ; la spec passe et le dit.
function baissesPossibles(mesure, base, chemin = []) {
  const lignes = []
  for (const [cle, v] of Object.entries(mesure)) {
    const ref = base?.[cle]
    if (v !== null && typeof v === 'object') lignes.push(...baissesPossibles(v, ref, [...chemin, cle]))
    else if (typeof v === 'number' && typeof ref === 'number' && v < ref) {
      lignes.push(`${[...chemin, cle].join(' / ')} : ${v} sous la base ${ref}, la base peut baisser (CAL_MESURES_ECRIRE=1)`)
    }
  }
  return lignes
}
function direBaisses(mesure, base) {
  for (const ligne of baissesPossibles(mesure, base)) {
    console.log(`ACAL1286 ${ligne}`)
    test.info().annotations.push({ type: 'base_peut_baisser', description: ligne })
  }
}

// Atelier mesuré sur le FOND DE REPLI (ACAL377), comme acceptation/acal6.spec.js::carteRefusee :
// le runner n'a pas de clé MapTiler, la base est donc `carte_disponible: false`.
async function carteRefusee(context) {
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    await repondreEnModifiant(route, (corps) => {
      corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-acal385', mapboxToken: null }
    })
  })
  await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({
    status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}',
  }))
}

// ── ACAL478 : mesure du premier écran, partagée par les deux cas ──
// Libellé normalisé d'un contrôle (ACAL1293) : aria-label, texte, titre, placeholder ou valeur.
async function lirePremierEcran(page, { sansAlertes = false } = {}) {
  return page.evaluate((exclure) => {
    const SEL = 'button, a[href], input, select, textarea, [role=tab]'
    const vw = window.innerWidth
    const vh = window.innerHeight
    const visible = (el) => {
      const r = el.getBoundingClientRect()
      if (!(r.width > 0 && r.height > 0) || !el.checkVisibility({ visibilityProperty: true })) return false
      let [g, h, d, b] = [Math.max(0, r.left), Math.max(0, r.top), Math.min(vw, r.right), Math.min(vh, r.bottom)] // L93J (ACAL1286) : seul compte ce qui se voit SANS défiler, dans chaque cadre qui coupe (« + Ajouter », défilé sous le pied, comptait)
      for (let a = el.parentElement; a; a = a.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(a).overflow)) { const c = a.getBoundingClientRect(); [g, h, d, b] = [Math.max(g, c.left), Math.max(h, c.top), Math.min(d, c.right), Math.min(b, c.bottom)] } return d - g > 1 && b - h > 1
    }
    // Le rail suffixe son nom accessible de l'état de l'étape (RailGuide : « Toit (fait) ») ; la maquette n'a que « Toit ».
    // Seul ce vocabulaire fermé, et seulement dans le rail, est retiré : le contrôle reste compté et comparé.
    const ETAT_RAIL = / \((à faire|en cours|fait|bloqué)\)$/
    // Un champ enveloppé par son étiquette (la v2 : « Longueur <champ> m ») est nommé par le texte propre de l'étiquette, jamais par sa
    // valeur (« 12,4 ») : un nom lu dans la valeur change à chaque saisie et ne peut pas être un pendant.
    const etiquette = (el) => [...(el.labels?.[0]?.childNodes ?? [])].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join(' ')
    const nom = (el) => {
      const lu = (el.getAttribute('aria-label') || etiquette(el) || el.innerText || el.title || el.getAttribute('placeholder') || el.value || '')
        .replace(/\s+/g, ' ').trim().toLowerCase()
      return el.closest('[data-testid="cal-rail-etapes"]') ? lu.replace(ETAT_RAIL, '') : lu
    }
    return [...document.querySelectorAll(SEL)].filter(visible)
      .filter((el) => !el.closest('[data-sonner-toast]') && !(exclure && el.closest('.cal-coque-alertes')))
      .map(nom)
  }, sansAlertes)
}
async function mesurerPremierEcran(page, options) {
  return (await lirePremierEcran(page, options)).length
}

// La base se met à jour par FUSION : chaque cas n'écrit que sa part.
function lireBase() {
  return existsSync(BASE) ? JSON.parse(readFileSync(BASE, 'utf8')) : {}
}
function fusionnerBase(part) {
  writeFileSync(BASE, `${JSON.stringify({ ...lireBase(), ...part }, null, 2)}
`)
}

// ACAL1286 — le premier écran de l'étape Toit contre la base (`noms` : les contrôles LUS sur l'écran par `lirePremierEcran`). Au-dessus :
// une ligne qui nomme l'étape, la grandeur et les deux nombres ; avec les pendants de la maquette v2, elle nomme aussi les contrôles en trop.
function ecartsPremierEcran(noms, baseControles, pendants = null) {
  if (noms.length <= baseControles) return []
  const enTrop = pendants ? controlesSansPendant(noms, pendants) : []
  return [`étape « toit » : contrôles du premier écran ${noms.length} dépasse la base ${baseControles}`
    + (enTrop.length ? ` ; sans pendant dans la maquette v2 : ${enTrop.map((n) => `« ${n} »`).join(', ')}` : '')]
}

// ── ACAL1189 : mesure par étape du mode guidé, partagée par le test et sa garde ──
const SEL_CONTROLES = 'button, a[href], input, select, textarea, [role=tab]'
// Onglets visibles du rail et contrôles visibles du panneau ouvert (sans limite de hauteur : on compte
// des éléments, jamais des pixels — la mesure ne dépend d'aucune police).
async function mesurerEtapeOuverte(page) {
  return page.evaluate((sel) => {
    const visible = (el) => {
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'
    }
    const rail = document.querySelector('[data-testid="cal-rail-onglets"]')
    // Coque (22/11) : l'écran d'une étape guidée est le PANNEAU D'ÉTAPE (`cal-panneau-etape`, absent des étapes
    // pleines) et/ou l'écran monté dans l'hôte `cal-onglet-panneau` (`display: contents`, sans boîte propre) :
    // on compte l'UNION des contrôles visibles des deux, sans double compte.
    const regions = [
      document.querySelector('[data-testid="cal-panneau-etape"]'),
      document.querySelector('[data-testid="cal-onglet-panneau"]'),
    ].filter(Boolean)
    const controles = new Set()
    // ACAL478 — les lignes du « prêt à envoyer » (`cal-pret-ligne-<code>`) viennent du verdict SERVI : leurs boutons (« Régler »,
    // « Tout voir », « Compléter la fiche technique ») dépendent des données de la base (fiche de l'onduleur du catalogue, longueur
    // du motif) et du chemin suivi. Ils ne sont pas des contrôles de la maquette : on compte tout le reste, sans rien relever.
    const servi = (el) => Boolean(el.closest('[data-testid^="cal-pret-ligne-"]'))
    for (const region of regions) for (const el of region.querySelectorAll(sel)) if (visible(el) && !servi(el)) controles.add(el)
    return {
      onglets: rail ? [...rail.querySelectorAll('[role=tab]')].filter(visible).length : 0,
      controles_panneau: controles.size,
    }
  }, SEL_CONTROLES)
}

// Réseau « calme » : aucune requête en vol depuis `calmeMs`. Un panneau d'étape charge son code puis ses
// données en plusieurs temps après le clic : `networkidle` seul rendrait la main avant le premier appel.
function suivreReseau(page) {
  const etat = { enCours: 0, dernier: Date.now() }
  const fin = () => { etat.enCours = Math.max(0, etat.enCours - 1); etat.dernier = Date.now() }
  page.on('request', () => { etat.enCours += 1; etat.dernier = Date.now() })
  page.on('requestfinished', fin)
  page.on('requestfailed', fin)
  return etat
}
async function attendreCalme(etat, calmeMs = 1500) {
  await expect.poll(() => etat.enCours === 0 && Date.now() - etat.dernier >= calmeMs,
    { intervals: [250], timeout: 90_000 }).toBe(true)
}

// Lit la même valeur quatre fois de suite (2 s) avant de la retenir : un panneau charge ses données après le
// clic (le réseau peut être lent) et une lecture trop tôt compterait un squelette, pas l'écran.
async function lireStable(lire) {
  let precedent = null
  let egales = 0
  await expect.poll(async () => {
    const v = JSON.stringify(await lire())
    egales = v === precedent ? egales + 1 : 0
    precedent = v
    return egales
  }, { intervals: [500], timeout: 60_000 }).toBeGreaterThanOrEqual(4)
  return JSON.parse(precedent)
}

// Étapes du rail : lues de la page (boutons `cal-etape-<cle>`, hors `-etat` / `-ecran`), jamais recopiées.
async function clesEtapesDuRail(page) {
  return page.evaluate(() => [...document.querySelectorAll('[data-testid="cal-rail-etapes"] [data-testid^="cal-etape-"]')]
    .map((el) => el.getAttribute('data-testid').replace('cal-etape-', ''))
    .filter((cle) => !/-(etat|ecran)$/.test(cle)))
}

// Écarts à la base : une ligne par grandeur au-dessus de sa valeur, qui NOMME l'étape et la grandeur.
function ecartsParEtape(mesure, basePar) {
  const ecarts = []
  for (const [cle, valeurs] of Object.entries(mesure)) {
    for (const [grandeur, v] of Object.entries(valeurs)) {
      const ref = basePar?.[cle]?.[grandeur]
      if (ref === undefined) ecarts.push(`étape « ${cle} » : ${grandeur} absente de la base (CAL_MESURES_ECRIRE=1)`)
      else if (v > ref) ecarts.push(`étape « ${cle} » : ${grandeur} ${v} dépasse la base ${ref}`)
    }
  }
  return ecarts
}

// ── ACAL989 : matrice de visibilité des six éléments d'action, par appareil et par moment ──
const APPAREILS = [
  { cle: '1440x900', largeur: 1440, hauteur: 900 },
  { cle: '390x844', largeur: 390, hauteur: 844 }, { cle: '1180x820', largeur: 1180, hauteur: 820 }, // ACAL1348 : la tablette aussi
]
const testid = (id) => `[data-testid="${id}"]`
// Liste de données : élément -> sélecteur -> moments où il sert (« Générer » devient « Resynchroniser » une fois le devis lié).
const ELEMENTS_ACTION = [
  { cle: 'consigne', nom: 'consigne de tracé', css: '#rp9-etat-vide', moments: ['avant_trace'] },
  { cle: 'terminer', nom: '« Terminer le tracé »', css: '#rp9-finish', moments: ['avant_trace'] },
  { cle: 'resume', nom: 'résumé kWc / production', css: testid('cal-resume-atelier'), moments: ['apres_fermeture', 'apres_generer'] },
  { cle: 'enregistrer', nom: '« Enregistrer le calepinage »', css: testid('cal-enregistrer-calepinage'), moments: ['apres_fermeture', 'apres_generer'] },
  { cle: 'generer', nom: '« Générer le devis »', css: testid('cal-generer-devis-haut'), // Coque (22/11) : le bouton doré de la barre du haut (il relaie le bouton du devis, resté sous « Avancé »)
    moments: ['apres_fermeture', 'apres_generer'] },
  { cle: 'rail', nom: 'rail d’étapes', css: testid('cal-rail-etapes'), moments: ['avant_trace', 'apres_fermeture', 'apres_generer'] },
]

// 1 = la boîte de l'élément n'est PAS entièrement dans la fenêtre sans défiler (0 = entièrement visible).
// Un booléen par cellule : un nombre de pixels dépendrait de la police du poste ; la base est un cliquet.
async function mesurerVisibilite(page, moment) {
  const attendus = ELEMENTS_ACTION.filter((e) => e.moments.includes(moment))
  const brut = await page.evaluate((elements) => {
    const vw = window.innerWidth
    const vh = window.innerHeight
    return elements.map(({ cle, css }) => {
      const el = document.querySelector(css)
      if (!el) return { cle, absent: true }
      const r = el.getBoundingClientRect()
      const entier = r.width > 0 && r.height > 0 && r.top >= 0 && r.left >= 0 && r.bottom <= vh && r.right <= vw
      return { cle, hors_ecran: entier ? 0 : 1, haut: Math.round(r.top), gauche: Math.round(r.left) }
    })
  }, attendus.map(({ cle, css }) => ({ cle, css })))
  const absents = brut.filter((b) => b.absent).map((b) => b.cle)
  expect(absents, `moment « ${moment} » : élément(s) absent(s) de la page`).toEqual([])
  const haut = Object.fromEntries(brut.map((b) => [b.cle, b.haut]))
  const gauche = Object.fromEntries(brut.map((b) => [b.cle, b.gauche]))
  if (haut.enregistrer !== undefined) {
    // Coque (22/11) : « Enregistrer » et « Générer le devis » sont dans la MÊME barre du haut : l'ordre de lecture
    // est alors la gauche (même rangée à 24 px près) ; sur deux rangées, le haut.
    const memeRangee = Math.abs(haut.enregistrer - haut.generer) < 24
    const precede = memeRangee ? gauche.enregistrer < gauche.generer : haut.enregistrer < haut.generer
    expect(precede, `« Enregistrer » (${gauche.enregistrer}, ${haut.enregistrer} px) doit précéder « Générer » (${gauche.generer}, ${haut.generer} px) — moment « ${moment} »`)
      .toBe(true)
  }
  return Object.fromEntries(brut.map((b) => [b.cle, b.hors_ecran]))
}

// Écarts à la base : nomme l'élément, l'appareil et le moment.
function ecartsVisibilite(mesure, base) {
  const ecarts = []
  for (const [appareil, moments] of Object.entries(mesure)) {
    for (const [moment, elements] of Object.entries(moments)) {
      for (const [cle, v] of Object.entries(elements)) {
        const ref = base?.[appareil]?.[moment]?.[cle]
        const nom = ELEMENTS_ACTION.find((e) => e.cle === cle)?.nom ?? cle
        if (ref === undefined) ecarts.push(`${nom} à ${appareil}, moment « ${moment} » : absent de la base (CAL_MESURES_ECRIRE=1)`)
        else if (v > ref) ecarts.push(`${nom} à ${appareil}, moment « ${moment} » : hors de la première hauteur d’écran (base : visible)`)
      }
    }
  }
  return ecarts
}

// Lead + calepinage créés par l'API (plus fiable que le formulaire sous charge). `layout` = document du
// contrat roof_layout_v2 : le toit est posé PAR L'API, jamais tracé à la souris — sur le fond de repli
// (carte sans position GPS) un tracé à la souris ne pose aucun panneau (« Surface trop petite pour une
// rangée »), or cette garde juge la visibilité des éléments de l'atelier, pas le geste de tracé.
const CAL = `${API_DJANGO}/calepinage`
const SCHEMA_LAYOUT = join(here, '../../backend/django_core/apps/calepinage/contract_samples/roof_layout_v2.schema.json')
async function calepinageParApi(request, prefixe, { layout = false, sansSite = false, adresse = null } = {}) {
  const T = { timeout: 120_000 }
  const lead = await lireJson(await request.post(`${API_DJANGO}/crm/leads/`, {
    ...T,
    data: { nom: uniq(prefixe), ville: 'Casablanca', telephone: telephoneMobileUnique(), type_installation: 'residentiel', facture_hiver: '800', ...(adresse ? { adresse } : {}) },
  }), 'lead')
  const cal = await lireJson(await request.post(`${CAL}/calepinages/`, { ...T, data: { lead: lead.id, titre: uniq(prefixe) } }), 'calepinage')
  await lireJson(await request.get(`${CAL}/calepinages/${cal.id}/design-context/`, T), 'design-context (amorce)')
  if (layout) {
    const lu = await lireJson(await request.get(`${CAL}/calepinages/${cal.id}/layout/`, T), 'layout')
    const document = JSON.parse(readFileSync(SCHEMA_LAYOUT, 'utf8')).exemple
    // ACAL1824 — l'exemple du contrat donne ses pans, obstacles et mesures en MÈTRES, refusés depuis ACAL2167 (plus de
    // 10 hectares) : les deux pans sont toujours posés sur le contour ([lng, lat], moitié sud et moitié nord).
    // Rien d'autre n'est en mètres.
    // Le plan de fond de l'exemple désigne une pièce jointe qui n'existe pas : son message d'erreur n'est pas mesuré ici.
    const [[lat0, lng0], , [lat1, lng1]] = document.outline
    const pan = (a, b) => [[lng0, a], [lng1, a], [lng1, b], [lng0, b]]
    const milieu = (lat0 + lat1) / 2
    document.zones[0] = { ...document.zones[0], vertices: pan(lat0, milieu), obstacles: [] }
    document.zones[1] = { ...document.zones[1], vertices: pan(milieu, lat1) }
    Object.assign(document, { exclusionZones: [], measurements: [] })
    delete document.underlay
    // Lot 48 — « Site non localisé » : personne n'a localisé le site (contrat roof_layout_v2 : `siteLocalise: null`), le lead n'a
    // pas de coordonnées ; l'atelier pose alors son bandeau au-dessus de la carte (ToitureDesign.jsx, `pv-sans-gps`).
    if (sansSite) document.siteLocalise = null
    await lireJson(await request.post(`${CAL}/calepinages/${cal.id}/layout/`, {
      ...T, headers: { 'If-Match': `"${lu.empreinte_document || ''}"` }, data: { roof_layout: document },
    }), 'écriture du layout')
  }
  return cal.id
}

// Les appels d'API partent des cookies du contexte : on charge d'abord une page de l'application, qui renouvelle
// un jeton expiré (le formulaire de leads n'a rien à faire dans ce rôle).
// R26-6 — Guidé | Expert passe dans le menu « Plus » du bandeau quand il n'y tient pas : on l'ouvre d'abord, rien d'autre ne change.
async function cliquerExpert(page, barre = page.getByTestId('cal-barre-projet'), plus = barre.locator('.cal-barre-plus:not([open]) > summary')) {
  if (await plus.isVisible()) await plus.click(); await barre.getByRole('button', { name: 'Expert' }).click() }
async function amorcerSession(page) {
  await page.goto('/apps')
  await expect(page.getByRole('heading', { name: 'Mes applications' })).toBeVisible({ timeout: 30_000 })
}

async function ouvrirAtelier(page, id, appareil) {
  await page.setViewportSize({ width: appareil.largeur, height: appareil.hauteur })
  await allerSansInterruption(page, `/calepinage/${id}`) // lot 97 : l'application se recharge parfois pendant ce `goto`
  await expect.poll(() => page.evaluate(() => Boolean(window.__taqinorRoofBooted)), { timeout: 240_000 }).toBe(true)
  await expect(page.getByTestId('cal-rail-etapes')).toBeVisible() // Coque (22/11) : le rail des étapes
  await expect(page.locator('#rp9-status')).not.toHaveText(/^Chargement/)
  await page.waitForLoadState('networkidle').catch(() => {})
}

// Atelier prêt : le bouton « Enregistrer le calepinage » actif (scène neuve ou modifiée) OU l'état seul « ✓ Enregistré … »
// (scène propre : plus de bouton). BarreEnregistrement rend l'un OU l'autre ; « Modifications non enregistrées » (même
// testid, sans `.cal-etat-ok`) ACCOMPAGNE le bouton depuis la coque : il n'est pas un état prêt, d'où la classe.
async function attendreAtelierPret(page) {
  const barre = page.getByTestId('cal-enregistrer-calepinage')
  await expect(barre.getByRole('button', { name: /Enregistrer le calepinage/ })
    .or(barre.locator('[data-testid="cal-etat-enregistrement"].cal-etat-ok')))
    .toBeEnabled({ timeout: 240_000 })
}

// ACAL1286/ACAL1293 — l'état de la maquette v2 (Main.dc.html) : un toit de 12,4 × 8,6 m créé à l'étape Toit guidée, puis
// enregistré (scène propre : D-ACAL-180 masque alors « Enregistrer »). C'est l'état où la base de l'étape Toit se mesure ;
// ces saisies préparent la mesure et ne sont pas des gestes du chemin lead → production.
async function poserToitDeLaMaquette(page) {
  await page.getByTestId('cal-etape-toit').click()
  await expect(page.getByTestId('cal-etape-toit')).toHaveAttribute('aria-current', 'step')
  await page.locator('#cal-toit-longueur').fill('12,4')
  await page.locator('#cal-toit-largeur').fill('8,6')
  await page.getByRole('button', { name: 'Créer le toit' }).click()
  // Le toit est fermé dans la scène (même critère que l'étape Toit : `#rp9-add-area` actif) et la scène est sale :
  // sans cela, « Enregistrer » partait avant le toit et l'atelier rouvert n'avait plus de toit.
  await attendreToitFerme(page)
  await expect(page.locator('[data-testid="cal-etat-enregistrement"].cal-etat-modifie')).toBeVisible({ timeout: 60_000 })
  await page.getByTestId('cal-enregistrer-calepinage').getByRole('button', { name: /Enregistrer le calepinage/ }).click()
  await expect(page.locator('[data-testid="cal-etat-enregistrement"].cal-etat-ok')).toHaveText(/Enregistré/, { timeout: 180_000 })
}
// Le toit de la scène est fermé (critère `ferme` de l'étape Toit) : après la création, et après réouverture (toit rechargé).
async function attendreToitFerme(page) {
  await expect(page.locator('#rp9-add-area'), 'toit fermé dans la scène').toBeEnabled({ timeout: 60_000 })
}

// ACAL1824 — K-COUCHE-FIXE (docs/audits/l5-calepinage/T2/classes/K-COUCHE-FIXE.md) : aucune pièce fixe ou flottante ne
// recouvre une réponse, une consigne ou une commande. `document.elementFromPoint` au centre de l'élément rend l'élément
// lui-même ou un descendant ; un centre hors de la fenêtre (null) est lui aussi refusé : la réponse doit être EN VUE.
const TAILLES_COUCHE = [
  { cle: '1440x900', largeur: 1440, hauteur: 900 },
  { cle: '1180x820', largeur: 1180, hauteur: 820 },
  { cle: '820x1180', largeur: 820, hauteur: 1180 },
  { cle: '390x844', largeur: 390, hauteur: 844 },
  { cle: '390x664', largeur: 390, hauteur: 664 },
]
// Les commandes de l'atelier mesurées à chaque taille : barre d'enregistrement, « Générer le devis », bouton de pied d'étape.
const COMMANDES_ATELIER = '[data-testid="cal-enregistrer-calepinage"] button, [data-testid="cal-generer-devis-haut"], [data-testid="cal-action-etape-suivante"]'
// Range les lectures d'un écran dans `fautes` ; un écran où rien n'a été mesuré est lui-même une faute.
const noteur = (fautes) => (ecran, taille, { fautes: liste, mesures }) => {
  if (mesures < 1) fautes.push(`${ecran} à ${taille.cle} — aucun élément mesuré : la garde n'a rien vérifié`)
  fautes.push(...liste.map((f) => `${ecran} à ${taille.cle} — ${f}`))
}
// Les éléments visibles de `css` dont le centre est recouvert (ou hors fenêtre) : une ligne par élément, qui le NOMME,
// et le nombre d'éléments réellement mesurés (une garde qui ne mesure rien ne prouve rien : le test exige au moins un).
async function recouverts(page, css, { defiler = false } = {}) {
  const cibles = page.locator(css)
  const n = await cibles.count()
  const fautes = []
  let mesures = 0
  for (let i = 0; i < n; i += 1) {
    const el = cibles.nth(i)
    if (!(await el.isVisible())) continue
    mesures += 1
    if (defiler) await el.scrollIntoViewIfNeeded()
    const lecture = await el.evaluate((node) => {
      const r = node.getBoundingClientRect()
      const x = r.left + r.width / 2
      const y = r.top + r.height / 2
      // Une consigne posée sur la carte (`#rp9-etat-vide`) est en `pointer-events: none` pour laisser cliquer la carte :
      // `elementFromPoint` la traverse toujours et rendait la carte, sans rien dire de ce qui est PEINT au-dessus.
      // Le temps de la lecture, l'élément mesuré redevient touchable ; ce qui le recouvre vraiment reste rendu.
      const avant = node.style.pointerEvents
      node.style.pointerEvents = 'auto'
      const dessus = document.elementFromPoint(x, y)
      node.style.pointerEvents = avant
      // Un nœud se nomme par son testid, sinon son id, sinon sa première classe, et par le testid de la pièce qui le porte.
      const nom = (n) => {
        const propre = n.dataset?.testid ? `[${n.dataset.testid}]` : n.id ? `#${n.id}` : (typeof n.className === 'string' && n.className ? `.${n.className.split(' ')[0]}` : '')
        const piece = n.parentElement?.closest('[data-testid]')?.dataset.testid
        return `${n.tagName.toLowerCase()}${propre}${piece ? ` dans [${piece}]` : ''}`
      }
      return {
        ok: Boolean(dessus) && (dessus === node || node.contains(dessus)),
        x: Math.round(x),
        y: Math.round(y),
        vw: window.innerWidth,
        vh: window.innerHeight,
        cible: nom(node),
        dessus: dessus ? nom(dessus) : 'hors fenêtre',
      }
    })
    if (!lecture.ok) fautes.push(`${lecture.cible} : centre en (${lecture.x}, ${lecture.y}) sur ${lecture.vw} × ${lecture.vh}, recouvert par ${lecture.dessus}`)
  }
  return { fautes, mesures }
}

// ACAL1824 — le toit cadré : chaque sommet du contour posé par l'API (le même `exemple.outline` du contrat, [lat, lng]) est
// projeté sur l'écran par la carte (sonde `sondeCarte`) ; l'élément au-dessus du sommet doit être la carte elle-même (ou un de
// ses descendants), jamais une barre, un panneau, un voile ou un toast. Un sommet hors de la fenêtre est refusé aussi.
async function sommetsDuToitRecouverts(page) {
  const contour = JSON.parse(readFileSync(SCHEMA_LAYOUT, 'utf8')).exemple.outline
  await expect.poll(() => page.evaluate(() => { const m = window.__carte440?.(); return Boolean(m) && !m.isMoving() }),
    { timeout: 60_000, intervals: [250] }).toBe(true)
  const lectures = await page.evaluate((points) => {
    const m = window.__carte440()
    const zone = m.getContainer()
    const cadre = zone.getBoundingClientRect()
    return points.map(([lat, lng], i) => {
      const p = m.project([lng, lat])
      const x = cadre.left + p.x
      const y = cadre.top + p.y
      const dessus = document.elementFromPoint(x, y)
      const piece = dessus?.parentElement?.closest('[data-testid], [class]')
      return {
        i: i + 1, x: Math.round(x), y: Math.round(y),
        ok: Boolean(dessus) && zone.contains(dessus),
        dessus: dessus ? `${dessus.tagName.toLowerCase()}${dessus.dataset?.testid ? `[${dessus.dataset.testid}]` : (dessus.className && typeof dessus.className === 'string' ? `.${dessus.className.split(' ')[0]}` : '')}${piece ? ` dans ${piece.dataset.testid ? `[${piece.dataset.testid}]` : `.${String(piece.className).split(' ')[0]}`}` : ''}` : 'hors fenêtre',
      }
    })
  }, contour)
  return { mesures: lectures.length, fautes: fautesDuToit(lectures) }
}
// Un contour projeté en un point ou en un trait (rejeu 7 du lot 42 à 1180 × 820 : « contour dégénéré, non mesuré ») met
// tous ses sommets sous le même pixel de la carte : la garde serait verte sans avoir regardé le toit. Sous AIRE_TOIT_MIN px²
// (un carré de 10 px de côté) d'aire projetée (formule du lacet), le toit n'est pas cadré : c'est une faute nommée.
const AIRE_TOIT_MIN = 100
function fautesDuToit(lectures) {
  const aire = Math.round(Math.abs(lectures.reduce((s, p, k) => {
    const q = lectures[(k + 1) % lectures.length]
    return s + p.x * q.y - q.x * p.y
  }, 0)) / 2)
  return [
    ...(aire < AIRE_TOIT_MIN
      ? [`toit cadré dégénéré : ${lectures.length} sommets sur ${aire} px² (minimum ${AIRE_TOIT_MIN}), la garde n’a rien vérifié`] : []),
    ...lectures.filter((l) => !l.ok).map((l) => `sommet ${l.i} du toit cadré en (${l.x}, ${l.y}) recouvert par ${l.dessus}`),
  ]
}

test('ACAL1824: la garde K-COUCHE-FIXE nomme l’élément recouvert', async ({ page }) => {
  await page.setContent('<button id="a" style="position:fixed;top:10px;left:10px;width:80px;height:40px">A</button>'
    + '<div style="position:fixed;top:0;left:0;width:200px;height:100px"></div>'
    + '<button id="b" style="position:fixed;top:300px;left:10px;width:80px;height:40px">B</button>'
    + '<p id="c" style="position:fixed;top:400px;left:10px;width:80px;height:40px;pointer-events:none;z-index:2">C</p>'
    + '<div style="position:fixed;top:380px;left:0;width:200px;height:100px;z-index:1"></div>'
    + '<p id="d" style="position:fixed;top:600px;left:10px;width:80px;height:40px;pointer-events:none">D</p>'
    + '<div style="position:fixed;top:580px;left:0;width:200px;height:100px"></div>')
  const a = await recouverts(page, '#a')
  const b = await recouverts(page, '#b')
  expect(a.fautes).toHaveLength(1)
  expect(a.mesures).toBe(1)
  expect(b.fautes).toEqual([])
  expect(b.mesures).toBe(1)
  // Consigne non touchable PEINTE au-dessus : pas une faute ; la même, peinte dessous : faute, et la consigne reste intouchable.
  expect((await recouverts(page, '#c')).fautes).toEqual([])
  expect((await recouverts(page, '#d')).fautes).toHaveLength(1)
  expect(await page.locator('#d').evaluate((n) => getComputedStyle(n).pointerEvents)).toBe('none')
  expect((await recouverts(page, '#absent')).mesures).toBe(0)
})

test('ACAL1824: un toit cadré dégénéré (sommets confondus) est une faute, jamais un vert', () => {
  const sommet = (i, x, y, ok = true) => ({ i, x, y, ok, dessus: ok ? 'canvas' : 'div[cal-barre-outils]' })
  const carre = [sommet(1, 100, 100), sommet(2, 300, 100), sommet(3, 300, 250), sommet(4, 100, 250)]
  expect(fautesDuToit(carre)).toEqual([])
  expect(fautesDuToit([carre[0], sommet(2, 300, 100, false), carre[2], carre[3]]))
    .toEqual(['sommet 2 du toit cadré en (300, 100) recouvert par div[cal-barre-outils]'])
  const confondus = [1, 2, 3, 4].map((i) => sommet(i, 590, 410))
  expect(fautesDuToit(confondus)).toEqual(['toit cadré dégénéré : 4 sommets sur 0 px² (minimum 100), la garde n’a rien vérifié'])
  expect(fautesDuToit([sommet(1, 0, 0), sommet(2, 400, 0), sommet(3, 800, 0)])).toHaveLength(1) // alignés : un trait
})

// Tout ce qui suit joue sur la pile, dans l'ordre et dans le même worker, mais SANS série : chaque cas crée ses propres
// lead et calepinage (aucun état partagé), donc un cas rouge n'en fait sauter aucun autre (en `serial`, l'échec d'ACAL385
// éteignait les 9 suivants chaque nuit). Les plafonds de la maquette (sans pile) restent dans un groupe à part, en fin de fichier.
test.describe('sur la pile (dans l’ordre, indépendants)', () => {
test.describe.configure({ mode: 'default' })

test('ACAL385: mesures de l’atelier ≤ base committée', async ({ page }) => {
  // le démarrage de l'atelier attend jusqu'à 240 s (voir ci-dessous) : le plafond par défaut de 60 s le coupait avant ;
  // + 180 s pour l'enregistrement du toit de la maquette (ACAL1286)
  test.setTimeout(420_000)
  await carteRefusee(page.context())
  let gestes = 0
  const geste = async (action) => { gestes += 1; return action() }

  // Lead créé par l'API (le formulaire dépasse 15 s dès que la liste des leads grossit : instable en CI comme ici) ;
  // les gestes comptés commencent APRÈS, à l'ouverture du calepinage.
  await amorcerSession(page)
  const nomLead = uniq('ACAL385 Lead')
  await lireJson(await page.request.post(`${API_DJANGO}/crm/leads/`, {
    timeout: 120_000,
    data: { nom: nomLead, ville: 'Casablanca', telephone: telephoneMobileUnique(), type_installation: 'residentiel', facture_hiver: '900' },
  }), 'lead')

  // ── gestes : du lead à la production lue ──
  await page.goto('/calepinage/nouveau')
  await geste(() => page.getByRole('tab', { name: 'Lead' }).click())
  await geste(() => page.locator('#cal-nouveau-lead').getByRole('combobox').click())
  await geste(() => page.getByRole('searchbox').fill(nomLead))
  await geste(() => page.getByRole('option', { name: new RegExp(nomLead) }).first().click())
  await geste(() => page.locator('#cal-nouveau-nom').fill(uniq('ACAL385 Toiture')))
  await geste(() => page.getByRole('button', { name: 'Créer le calepinage' }).click())
  await expect(page).toHaveURL(/\/calepinage\/\d+/)
  await expect(page.getByTestId('cal-rail-etapes')).toBeVisible() // Coque (22/11) : le rail des étapes
  await attendreAtelierPret(page)
  await expect(page.locator('#rp9-status')).not.toHaveText(/^Chargement/)
  await page.waitForLoadState('networkidle').catch(() => {})
  await poserToitDeLaMaquette(page) // ACAL1286 : la base se mesure à l'étape Toit, dans l'état de la maquette v2
  await page.waitForLoadState('networkidle').catch(() => {})

  const carte = false // fond de repli forcé (cf. carteRefusee)

  // ── (a)(b)(c) : premier écran de l'atelier, sans scroll ; contrôles comptés SANS le bandeau d'alerte (ACAL1293, 15/12) ──
  const mesures = await page.evaluate(() => {
    const SEL = 'button, a[href], input, select, textarea, [role=tab]'
    const vw = window.innerWidth
    const vh = window.innerHeight
    const visible = (el) => {
      const r = el.getBoundingClientRect()
      if (!(r.width > 0 && r.height > 0) || !el.checkVisibility({ visibilityProperty: true })) return false
      let [g, h, d, b] = [Math.max(0, r.left), Math.max(0, r.top), Math.min(vw, r.right), Math.min(vh, r.bottom)] // même règle que `lirePremierEcran`
      for (let a = el.parentElement; a; a = a.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(a).overflow)) { const c = a.getBoundingClientRect(); [g, h, d, b] = [Math.max(g, c.left), Math.max(h, c.top), Math.min(d, c.right), Math.min(b, c.bottom)] } return d - g > 1 && b - h > 1
    }
    // Le bandeau d'alerte sort du COMPTE (amendement du 15/12), pas des cibles ; un toast, message passager, sort de toute mesure.
    const tous = [...document.querySelectorAll(SEL)].filter((el) => visible(el) && !el.closest('[data-sonner-toast]'))
    const ctrls = tous.filter((el) => !el.closest('.cal-coque-alertes'))
    const tailles = new Set()
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.nodeValue.trim() || !n.parentElement || !visible(n.parentElement) || n.parentElement.closest('[data-sonner-toast]')) continue
      tailles.add(getComputedStyle(n.parentElement).fontSize)
    }
    const petits = tous.filter((el) => {
      const r = el.getBoundingClientRect()
      return Math.min(r.width, r.height) < 44
    })
    return { controles_visibles: ctrls.length, tailles_texte_distinctes: tailles.size, cibles_sous_44px: petits.length }
  })

  // ── (d) production lue ──
  // Coque (22/11) : l'étape Résultats ouvre elle-même la production (plus de rail d'onglets en guidé) — un geste de moins.
  await geste(() => page.getByTestId('cal-etape-resultats').click())
  await expect(page).toHaveURL(/onglet=production/)
  await expect(page.getByTestId('cal-onglet-panneau')).toBeAttached()

  const actuel = { carte_disponible: carte, ...mesures, gestes_lead_production: gestes }

  if (ECRIRE) {
    fusionnerBase(actuel) // fusion : les sections des autres cas (mode_guide, visibilite) sont gardées
    return
  }
  expect(existsSync(BASE), 'base absente : lancer une fois avec CAL_MESURES_ECRIRE=1 puis committer le JSON').toBeTruthy()
  const base = JSON.parse(readFileSync(BASE, 'utf8'))
  test.skip(base.carte_disponible !== carte,
    `base mesurée avec carte_disponible=${base.carte_disponible}, cet environnement l’a à ${carte} : mesures non comparables`)
  // Toutes les grandeurs relevées d'un coup (une valeur neuve de la base se lit dans la sortie, jamais dans le JSON).
  console.log(`ACAL385 mesuré : ${JSON.stringify(actuel)}`)
  const depassements = CLES.filter((cle) => !(actuel[cle] <= base[cle]))
    .map((cle) => `${cle} : ${actuel[cle]} dépasse la base ${base[cle]}`)
  expect(depassements, 'grandeurs de l’atelier au-dessus de la base').toEqual([])
  direBaisses(actuel, base)
})

// ACAL989 — l'action suivante et le chiffre résultat restent dans la PREMIÈRE hauteur d'écran, à 1440×900
// et 390×844, aux moments où ils servent : avant le tracé, après la fermeture du toit (posé par l'API), après
// « Générer le devis ». La base `visibilite` est un cliquet : un élément visible ne peut plus sortir de l'écran.
test('ACAL989: les six éléments d’action restent dans la première hauteur d’écran', async ({ page }) => {
  test.setTimeout(600_000)
  await carteRefusee(page.context())
  await amorcerSession(page)
  const vide = await calepinageParApi(page.request, 'ACAL989 Vide')

  const mesure = {}
  for (const appareil of APPAREILS) {
    const m = {}
    // Un calepinage neuf par appareil : « Générer » y part du même état (aucun devis lié).
    const trace = await calepinageParApi(page.request, 'ACAL989 Toit', { layout: true })
    await ouvrirAtelier(page, vide, appareil)
    await expect(page.locator('#rp9-etat-vide')).toBeVisible()
    m.avant_trace = await mesurerVisibilite(page, 'avant_trace')

    await ouvrirAtelier(page, trace, appareil)
    await expect(page.getByTestId('cal-resume-panneaux')).toHaveText(/^[1-9]\d*\s+panneau/)
    await attendreAtelierPret(page)
    m.apres_fermeture = await mesurerVisibilite(page, 'apres_fermeture')

    // « Générer le devis » : on attend la RÉPONSE du serveur (devis créé ou refus qui nomme le champ ; son statut
    // est noté en annotation), puis on rouvre l'atelier depuis le serveur : l'état mesuré ne dépend pas de ce que
    // le catalogue a répondu.
    const generer = page.getByTestId('cal-generer-devis-haut')
    if (await generer.count() > 0) {
      const reponse = page.waitForResponse((r) => /generer-devis/.test(r.url()) && r.request().method() === 'POST', { timeout: 60_000 })
        .then((r) => r.status(), () => 'sans réponse')
      await generer.scrollIntoViewIfNeeded()
      await generer.click()
      test.info().annotations.push({ type: `generer_${appareil.cle}`, description: String(await reponse) })
    }
    await ouvrirAtelier(page, trace, appareil)
    m.apres_generer = await mesurerVisibilite(page, 'apres_generer')
    mesure[appareil.cle] = m
  }

  if (ECRIRE) {
    fusionnerBase({ visibilite: mesure })
    return
  }
  const base = lireBase().visibilite
  expect(base, 'section visibilite absente : lancer une fois avec CAL_MESURES_ECRIRE=1 puis committer le JSON').toBeTruthy()
  expect(ecartsVisibilite(mesure, base), 'élément(s) hors de la première hauteur d’écran').toEqual([])
})

// ACAL989/ACAL1189 — la garde elle-même : sans pile, une valeur au-dessus de la base DOIT être refusée en nommant
// l'élément (ou l'étape) et la grandeur — sinon la garde ne garderait rien.
test('ACAL989+ACAL1189: la comparaison à la base échoue en nommant élément, appareil, étape et grandeur', () => {
  const base = { '390x844': { avant_trace: { terminer: 0, rail: 1 } } }
  const ecarts = ecartsVisibilite({ '390x844': { avant_trace: { terminer: 1, rail: 1 } } }, base)
  expect(ecarts).toHaveLength(1)
  expect(ecarts[0]).toContain('« Terminer le tracé » à 390x844')
  expect(ecarts[0]).toContain('avant_trace')
  expect(ecartsVisibilite({ '390x844': { avant_trace: { terminer: 0, rail: 1 } } }, base)).toEqual([])
  const basePar = { resultats: { onglets: 3, controles_panneau: 20 } }
  const ecartsEtape = ecartsParEtape({ resultats: { onglets: 4, controles_panneau: 20 } }, basePar)
  expect(ecartsEtape).toEqual(['étape « resultats » : onglets 4 dépasse la base 3'])
  expect(ecartsParEtape({ resultats: { onglets: 3, controles_panneau: 20 } }, basePar)).toEqual([])
})

// ACAL478 — budget de simplicité du MODE GUIDÉ (mode expert éteint, par défaut).
// Seuls les « 5 étapes » viennent du squelette du complément ; tous les autres
// seuils sont LUS dans `mode_guide` de la base (mesurés, jamais tapés ici).
test('ACAL478: budget du mode guidé', async ({ page }) => {
  test.setTimeout(900_000) // trois démarrages de l'atelier (240 s au plus chacun) + l'enregistrement du toit de la maquette
  await carteRefusee(page.context())
  await amorcerSession(page)
  // Lead + calepinage par l'API (le formulaire dépasse parfois 15 s sous charge : le chemin par formulaire reste joué par ACAL385).
  const id = await calepinageParApi(page.request, 'ACAL478'); await poserToitParApi(page.request, id, { simple: true }) // ACAL2168 : un toit, sans champ au sol (l'état de la base)
  await ouvrirAtelier(page, id, { largeur: 1280, hauteur: 720 })
  await attendreAtelierPret(page)

  // Le mode expert est éteint (état d'un utilisateur neuf).
  await expect(page.getByTestId('cal-mode-expert')).not.toBeChecked()

  // Coque (22/11) : le rail porte aussi « Avancé » (feuille, pas une étape) : on ne compte que les boutons `cal-etape-<cle>`.
  const etapes = (await clesEtapesDuRail(page)).length

  // ACAL1189 — chaque étape du rail, ouverte tour à tour : onglets visibles + contrôles du panneau ouvert. Mesuré sur le
  // calepinage NEUF (sans toit), l'état où `par_etape` a toujours été relevé : le cliquet par étape garde sa force.
  const cles = await clesEtapesDuRail(page)
  expect(cles, 'étapes du rail (budget : 5)').toHaveLength(5)
  const parEtape = {}
  const reseau = suivreReseau(page)
  for (const cle of cles) {
    await page.getByTestId(`cal-etape-${cle}`).click()
    await expect(page.getByTestId(`cal-etape-${cle}`)).toHaveAttribute('aria-current', 'step')
    await attendreCalme(reseau)
    parEtape[cle] = await lireStable(() => mesurerEtapeOuverte(page))
  }

  // Chemin lead -> production : AUCUNE saisie, aucun détour par `fiches`/`reglages`.
  // Coque (22/11) : l'étape Résultats ouvre elle-même la production (plus de rail d'onglets en guidé).
  await page.getByTestId('cal-etape-resultats').click()
  await expect(page).toHaveURL(/onglet=production/)
  await expect(page.getByTestId('cal-onglet-panneau')).toBeAttached()
  for (const cle of ['fiches', 'reglages']) {
    await expect(page.locator(`[data-testid="cal-onglet-${cle}"][aria-selected="true"]`),
      `l'onglet ${cle} ne doit pas être requis avant un premier résultat`).toHaveCount(0)
  }

  // ACAL1286 : premier écran dans l'état de la maquette v2 (toit 12,4 × 8,6 m créé à la main puis enregistré, sur un calepinage NEUF : `id` a déjà son toit par l'API), atelier ROUVERT, sans bandeau d'alerte (ACAL1293).
  const neuf = await calepinageParApi(page.request, 'ACAL478 Maquette'); await ouvrirAtelier(page, neuf, { largeur: 1280, hauteur: 720 })
  await attendreAtelierPret(page)
  await poserToitDeLaMaquette(page)
  await ouvrirAtelier(page, neuf, { largeur: 1280, hauteur: 720 })
  await attendreAtelierPret(page)
  await attendreToitFerme(page)
  await expect(page.getByTestId('cal-etape-toit')).toHaveAttribute('aria-current', 'step')
  const nomsPremierEcran = await lirePremierEcran(page, { sansAlertes: true })
  const controles = nomsPremierEcran.length
  console.log(`ACAL478 mesuré : ${JSON.stringify({ etapes, controles_premier_ecran: controles, par_etape: parEtape })}`)

  if (ECRIRE) {
    let commit = process.env.GITHUB_SHA || ''
    if (!commit) { try { commit = execSync('git rev-parse HEAD').toString().trim() } catch { commit = 'inconnu' } }
    fusionnerBase({
      mode_guide: {
        ...lireBase().mode_guide,
        mesure_le: new Date().toISOString().slice(0, 10),
        commit_mesure: commit,
        etapes,
        controles_premier_ecran: controles,
        par_etape: parEtape,
      },
    })
  }

  expect(etapes, `le mode guidé compte ${etapes} étapes (budget : 5)`).toBeLessThanOrEqual(5)
  const base = lireBase().mode_guide
  expect(base, 'section mode_guide absente : lancer une fois avec CAL_MESURES_ECRIRE=1 puis committer le JSON').toBeTruthy()
  expect(ecartsPremierEcran(nomsPremierEcran, base.controles_premier_ecran), 'premier écran de l’étape Toit au-dessus de sa base').toEqual([])
  expect(base.par_etape, 'mode_guide.par_etape absente : lancer une fois avec CAL_MESURES_ECRIRE=1 puis committer le JSON').toBeTruthy()
  expect(ecartsParEtape(parEtape, base.par_etape), 'étape(s) du mode guidé au-dessus de leur base').toEqual([])
  direBaisses({ controles_premier_ecran: controles, par_etape: parEtape }, base)
})

// ACAL1286 — le mutant de la ligne, joué sur l'ÉCRAN (le cas hors série ne compare que des nombres) : un bouton visible de plus dans
// le panneau de l'étape Toit est LU par la mesure, et la comparaison échoue en le nommant. Même état que la base (toit de la maquette
// v2 créé à la main, enregistré, atelier rouvert, 1280 × 720, sans bandeau d'alerte). Rien n'est écrit dans la base.
test('ACAL1286: un bouton visible en plus à l’étape Toit est lu sur l’écran et fait échouer la comparaison, nommé', async ({ page, browser }) => {
  test.setTimeout(600_000) // deux démarrages de l'atelier + l'enregistrement du toit de la maquette
  await carteRefusee(page.context())
  await amorcerSession(page)
  const id = await calepinageParApi(page.request, 'ACAL1286 Mutant')
  await ouvrirAtelier(page, id, { largeur: 1280, hauteur: 720 })
  await attendreAtelierPret(page)
  await poserToitDeLaMaquette(page)
  await ouvrirAtelier(page, id, { largeur: 1280, hauteur: 720 })
  await attendreAtelierPret(page)
  await attendreToitFerme(page)
  await expect(page.getByTestId('cal-etape-toit')).toHaveAttribute('aria-current', 'step')
  await page.waitForLoadState('networkidle').catch(() => {})
  const avant = await lireStable(() => lirePremierEcran(page, { sansAlertes: true }))
  const base = lireBase().mode_guide.controles_premier_ecran
  console.log(`ACAL1286 écran de l’étape Toit : ${avant.length} contrôles (base ${base}) : ${JSON.stringify(avant)}`)
  // L'écran d'avant le mutant tient sous la base : sinon le rouge ci-dessous ne prouverait rien de plus que ACAL478.
  expect(ecartsPremierEcran(avant, base), 'écran sans mutant').toEqual([])

  // Le mutant : un bouton de 44 px posé SUR l'écran de l'étape, hors du flux (fixe, coin bas gauche de la carte) : glissé dans le
  // panneau il poussait deux commandes du pied sous le pli, et le compte baissait au lieu de monter (35 attendu, 33 lu).
  const MUTANT = 'bouton en trop acal1286'
  await page.getByTestId('cal-coque').evaluate((coque, nom) => {
    const bouton = document.createElement('button')
    bouton.type = 'button'
    bouton.textContent = nom
    bouton.style.cssText = 'position:fixed;left:120px;bottom:24px;z-index:2147483647;min-width:44px;min-height:44px'
    coque.appendChild(bouton)
  }, MUTANT)
  const apres = await lirePremierEcran(page, { sansAlertes: true })
  expect(apres, 'le bouton ajouté est lu sur l’écran').toContain(MUTANT)
  expect(apres.length, 'un contrôle de plus, et un seul').toBe(avant.length + 1)

  // Contre l'écran d'avant (la base au plus serré) : rouge, l'étape, la grandeur et les deux nombres nommés.
  expect(ecartsPremierEcran(apres, avant.length))
    .toEqual([`étape « toit » : contrôles du premier écran ${avant.length + 1} dépasse la base ${avant.length}`])
  // Avec les pendants de la maquette v2 : le bouton en trop est nommé, et lui seul.
  const maquette = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await maquette.goto(pathToFileURL(MAQUETTE_V2).href)
  const pendants = new Set(await lirePremierEcran(maquette))
  await maquette.close()
  expect(controlesSansPendant(apres, pendants), 'seul le mutant est sans pendant').toEqual([MUTANT])
  expect(ecartsPremierEcran(apres, avant.length, pendants)).toEqual([
    `étape « toit » : contrôles du premier écran ${avant.length + 1} dépasse la base ${avant.length} ; sans pendant dans la maquette v2 : « ${MUTANT} »`])
  // Contre la base committée : rouge dès que l'écran d'avant est AU niveau de la base ; en dessous, la marge est dite (la base peut baisser).
  if (avant.length === base) {
    expect(ecartsPremierEcran(apres, base)).toEqual([`étape « toit » : contrôles du premier écran ${base + 1} dépasse la base ${base}`])
  } else {
    const marge = `écran à ${avant.length} contrôles, base à ${base} : un bouton de plus passe encore sous la base committée, qui peut baisser (CAL_MESURES_ECRIRE=1)`
    console.log(`ACAL1286 ${marge}`)
    test.info().annotations.push({ type: 'base_peut_baisser', description: marge })
  }
})

// ACAL1442 — panneau Expert de l'étape Toit : étiquettes au-dessus des champs, boutons d'environnement DANS le
// panneau, totaux et boutons de la liste des pans sans chevauchement (≥ 44 px de cible). Mesure DOM, jamais de pixel.
const rectsSeChevauchent = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1
function chevauchements(boites) {
  const noms = Object.keys(boites)
  const ecarts = []
  for (let i = 0; i < noms.length; i += 1) {
    for (let j = i + 1; j < noms.length; j += 1) {
      if (rectsSeChevauchent(boites[noms[i]], boites[noms[j]])) ecarts.push(`${noms[i]} chevauche ${noms[j]}`)
    }
  }
  return ecarts
}

test('ACAL1442: la garde de chevauchement nomme les deux boîtes qui se recouvrent', () => {
  const a = { left: 0, top: 0, right: 100, bottom: 44 }
  expect(chevauchements({ totaux: a, bouton: { left: 50, top: 20, right: 150, bottom: 64 } })).toEqual(['totaux chevauche bouton'])
  expect(chevauchements({ totaux: a, bouton: { left: 100, top: 0, right: 200, bottom: 44 } })).toEqual([])
})

test('ACAL1442: panneau Expert de l’étape Toit à 1440 × 900 — rien ne se chevauche, rien ne déborde', async ({ page }) => {
  test.setTimeout(600_000)
  await carteRefusee(page.context())
  await amorcerSession(page)
  const id = await calepinageParApi(page.request, 'ACAL1442 Toit', { layout: true })
  await ouvrirAtelier(page, id, APPAREILS[0])
  await page.getByTestId('cal-barre-projet').getByRole('button', { name: 'Expert' }).click()
  await page.locator('#rp9-setback-parapet').scrollIntoViewIfNeeded()
  const mesure = await page.evaluate(() => {
    const boite = (el) => {
      const r = el.getBoundingClientRect()
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, h: r.height, w: r.width }
    }
    const champ = document.getElementById('rp9-setback-parapet')
    const etiquette = champ?.closest('label')
    const panneauEnv = document.getElementById('rp9-env-panel')
    const lignes = [...document.querySelectorAll('#rp9-areas-list [data-area-row]')]
    return {
      etiquetteAuDessus: Boolean(champ && etiquette) && etiquette.getBoundingClientRect().top <= champ.getBoundingClientRect().top - 8,
      env: panneauEnv ? [...panneauEnv.querySelectorAll('.rp9-btn')].map((b) => ({ ...boite(b), panneauDroite: panneauEnv.getBoundingClientRect().right })) : [],
      totaux: [...document.querySelectorAll('#rp9-areas-window dd')].map(boite),
      lignes: lignes.map((l) => [...l.querySelectorAll('button')].map(boite)),
    }
  })
  expect(mesure.etiquetteAuDessus, '« Retrait d’acrotère » doit être au-dessus de son champ').toBe(true)
  for (const b of mesure.env) expect(b.right, 'bouton d’environnement hors du panneau').toBeLessThanOrEqual(b.panneauDroite + 1)
  expect(chevauchements(Object.fromEntries(mesure.totaux.map((b, i) => [`total ${i + 1}`, b]))), 'totaux de la liste des pans').toEqual([])
  for (const [i, boutons] of mesure.lignes.entries()) {
    expect(chevauchements(Object.fromEntries(boutons.map((b, j) => [`pan ${i + 1} bouton ${j + 1}`, b]))), `boutons du pan ${i + 1}`).toEqual([])
    for (const b of boutons) expect(b.h, `cible du pan ${i + 1}`).toBeGreaterThanOrEqual(44)
  }
})

test('Rejeu 19: fenêtre Expert de l’étape Toit — 0 chevauchement, contrôles ≥ 44 px, étiquettes au-dessus (1440 × 900)', async ({ page }) => {
  test.setTimeout(600_000)
  await carteRefusee(page.context())
  await amorcerSession(page)
  const id = await calepinageParApi(page.request, 'Rejeu19 Expert Toit', { layout: true })
  await ouvrirAtelier(page, id, { largeur: 1440, hauteur: 900 })
  await page.getByTestId('cal-barre-projet').getByRole('button', { name: 'Expert' }).click()
  await expect(page.locator('#rp9-areas-window')).toBeVisible({ timeout: 60_000 })
  // Les cases se touchent par leur libellé cliquable ; les curseurs (type range) ont leur propre garde (ACAL1818).
  const lire = () => page.evaluate(() => {
    const boite = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, h: r.height } }
    const controles = {}
    for (const el of document.querySelectorAll('#rp9-areas-window :is(button, input, select, textarea, summary)')) {
      if (el.type === 'range' || el.type === 'hidden' || el.closest('details:not([open])') && el.tagName !== 'SUMMARY') continue
      const cible = el.type === 'checkbox' ? (el.closest('label') || el) : el
      const b = boite(cible)
      if (b.h > 0) controles[`${el.id || el.textContent.trim().slice(0, 30) || el.tagName}#${Object.keys(controles).length}`] = b
    }
    const dessus = (idChamp) => {
      const champ = document.getElementById(idChamp), lab = document.querySelector(`label[for="${idChamp}"]`)
      return champ && lab && champ.offsetParent ? lab.getBoundingClientRect().top < champ.getBoundingClientRect().top - 8 : null
    }
    return { controles, dessus: { debord: dessus('rp9-overhang-input'), acces: dessus('rp9-seuil-acces') } }
  })
  const mesure = await lire()
  expect(chevauchements(mesure.controles), 'contrôles de la fenêtre Expert').toEqual([])
  expect(Object.entries(mesure.controles).filter(([, b]) => b.h < 44).map(([nom, b]) => `${nom} ${Math.round(b.h)} px`), 'cibles sous 44 px').toEqual([])
  for (const [nom, v] of Object.entries(mesure.dessus)) if (v !== null) expect(v, `étiquette « ${nom} » au-dessus de son champ`).toBe(true)
})

// Rejeu 20 (ACAL1442) — cibles tactiles mesurées sur la BOÎTE du contrôle (jamais sur un pseudo-élément), fond de repli de carte.
// Une case se touche par sa ligne / son libellé cliquable. Écrit pour la CI (pas de pile locale : non lancé).
const boiteDe = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: r.width, h: r.height } }

test('Rejeu 20: cibles tactiles ≥ 44 px — poignée du tiroir à 390 (96 × 44, sans recouvrir une autre cible)', async ({ page }) => {
  test.setTimeout(600_000)
  await carteRefusee(page.context())
  await amorcerSession(page)
  const id = await calepinageParApi(page.request, 'Rejeu20 Poignee', { layout: true })
  await ouvrirAtelier(page, id, { largeur: 390, hauteur: 844 })
  const poignee = page.locator('.cal-panneau-etape[data-tiroir="1"] .cal-tiroir-poignee')
  await expect(poignee).toBeVisible({ timeout: 60_000 })
  const m = await page.evaluate(([boite]) => {
    const f = new Function(`return ${boite}`)()
    const p = document.querySelector('.cal-panneau-etape[data-tiroir="1"] .cal-tiroir-poignee')
    const voisines = {}
    for (const el of document.querySelectorAll('.cal-panneau-etape[data-tiroir="1"] :is(button, input, select, summary, a[href]):not(.cal-tiroir-poignee)')) {
      const b = f(el); if (b.h > 0) voisines[`${el.textContent.trim().slice(0, 24) || el.tagName}#${Object.keys(voisines).length}`] = b
    }
    return { poignee: f(p), voisines }
  }, [boiteDe.toString()])
  expect(Math.round(m.poignee.w), 'largeur de la poignée').toBeGreaterThanOrEqual(44)
  expect(Math.round(m.poignee.h), 'hauteur de la poignée').toBeGreaterThanOrEqual(44)
  expect(chevauchements({ poignee: m.poignee, ...m.voisines }), 'la poignée ne recouvre aucune autre cible du tiroir').toEqual([])
})

test('Rejeu 20: cibles tactiles ≥ 44 px — Expert à 820 (annuler / rétablir, kWh/an, « ? », case « déjà dans mes factures »)', async ({ page }) => {
  test.setTimeout(600_000)
  await carteRefusee(page.context())
  await amorcerSession(page)
  const id = await calepinageParApi(page.request, 'Rejeu20 Expert 820', { layout: true })
  await ouvrirAtelier(page, id, { largeur: 820, hauteur: 1180 })
  // Annuler / rétablir (`.cal-outil-carte`, EtapeToit.jsx::BarreOutils) sont les boutons de la barre d'outils de la carte : l'écran
  // guidé de l'étape Toit seul les monte (parcoursGuide.js::ecranCoque rend `null` en Expert, qui ne monte aucun écran d'étape).
  // Ils se mesurent donc là, à 820, avant de passer en Expert pour le reste.
  await page.getByTestId('cal-etape-toit').click()
  await expect(page.locator('.cal-coque-sur-carte .cal-barre-outils-carte')).toBeVisible({ timeout: 60_000 })
  await expect(page.locator('.cal-outil-carte[aria-label="Annuler"]')).toBeVisible()
  await expect(page.locator('.cal-outil-carte[aria-label="Rétablir"]')).toBeVisible()
  const boutonsCarte = await page.evaluate(([boite]) => {
    const f = new Function(`return ${boite}`)()
    return [...document.querySelectorAll('.cal-outil-carte')].map(f).filter((b) => b.h > 0)
  }, [boiteDe.toString()])
  await cliquerExpert(page) // R26-6 : à 820 px, Guidé | Expert peut être rangé dans « Plus »
  await expect(page.locator('#rp9-areas-window')).toBeVisible({ timeout: 60_000 })
  const m = await page.evaluate(([boite]) => {
    const f = new Function(`return ${boite}`)()
    const lire = (css, cible = (el) => el) => [...document.querySelectorAll(css)].map(cible).map(f).filter((b) => b.h > 0)
    return {
      'kWh/an': lire('.rp9-sort'),
      '« ? » du rail': lire("button[aria-label^='À quoi sert']"),
      'case « déjà dans mes factures »': lire('[data-cons-charge-deja], [data-cons-charge-nouvelle-deja]', (el) => el.closest('label') || el),
    }
  }, [boiteDe.toString()])
  const mesures = { 'annuler / rétablir': boutonsCarte, ...m }
  const trop = Object.entries(mesures).flatMap(([nom, l]) => l.filter((b) => b.w < 44 - 0.5 || b.h < 44 - 0.5).map((b) => `${nom} ${Math.round(b.w)} × ${Math.round(b.h)}`))
  expect(boutonsCarte.length, 'les boutons de la carte sont mesurés').toBeGreaterThan(1)
  expect(trop, 'cibles sous 44 × 44 px').toEqual([])
})

test('Rejeu 20: cibles tactiles ≥ 44 px — « Type d’arête » sur une ligne, au-dessus de son menu, à 390', async ({ page }) => {
  test.setTimeout(600_000)
  await carteRefusee(page.context())
  await amorcerSession(page)
  const id = await calepinageParApi(page.request, 'Rejeu20 Arete', { layout: true })
  await ouvrirAtelier(page, id, { largeur: 390, hauteur: 844 })
  await cliquerExpert(page) // R26-6 : à 820 px, Guidé | Expert peut être rangé dans « Plus »
  // `#rp9-edge-type` vit dans `#rp9-edge-panel`, accroché à `#rp9-areas-window` (edgesUi.ts::ensurePanel), lui-même dans le corps
  // du panneau d'étape. Au téléphone (< 640 px) ce panneau est le TIROIR du bas ; en Expert il s'ouvre RÉDUIT (96 px) et son corps
  // est en `display: none` (56-coque-responsive.css, `[data-expert='1'] … [data-deplie='0'] .cal-panneau-etape-corps`) : la
  // fenêtre n'est atteignable qu'en l'ouvrant par sa poignée, comme le fait l'utilisateur. Puis `#rp9-areas-window` reste
  // `hidden` tant que `zones.ts::renderAreasPanel` n'a aucun résultat à montrer.
  const poignee = page.locator('.cal-panneau-etape[data-tiroir="1"] .cal-tiroir-poignee')
  await expect(poignee).toBeVisible({ timeout: 60_000 })
  if ((await poignee.getAttribute('aria-expanded')) !== 'true') await poignee.click()
  await expect(poignee).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('.cal-panneau-etape[data-tiroir="1"]')).toHaveAttribute('data-deplie', '1')
  await expect(page.locator('#rp9-areas-window')).toBeVisible({ timeout: 60_000 })
  await expect(page.locator('#rp9-edge-type')).toBeVisible({ timeout: 60_000 })
  await page.locator('#rp9-edge-type').scrollIntoViewIfNeeded()
  const m = await page.evaluate(() => {
    const sel = document.getElementById('rp9-edge-type'), lab = sel.closest('label')
    const ecart = document.createRange(); ecart.selectNodeContents([...lab.childNodes].find((n) => n.nodeType === 3 && n.textContent.includes('arête')))
    const lignes = new Set([...ecart.getClientRects()].map((r) => Math.round(r.top))).size
    return { lignes, texteBas: ecart.getBoundingClientRect().bottom, menuHaut: sel.getBoundingClientRect().top, menuH: sel.getBoundingClientRect().height }
  })
  expect(m.lignes, 'le libellé « Type d’arête » tient sur une ligne').toBe(1)
  expect(m.texteBas, 'le libellé est au-dessus du menu').toBeLessThanOrEqual(m.menuHaut + 1)
  expect(m.menuH, 'hauteur du menu').toBeGreaterThanOrEqual(44)
})

// ACAL1818 — le curseur « Heure du soleil » de l'étape Panneaux se touche sur 44 px (pointeur grossier, 390 × 844). Mesure
// DOM : la zone du champ, jamais sa piste dessinée (6 px). Écrit pour la CI ; la vue client a le même curseur (56-coque-responsive.css).
test('ACAL1818: curseur « Heure du soleil » ≥ 44 px de haut à 390 × 844 (pointeur grossier)', async ({ browser }) => {
  test.setTimeout(600_000)
  const contexte = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 })
  try {
    const page = await contexte.newPage()
    await carteRefusee(contexte)
    await amorcerSession(page)
    const id = await calepinageParApi(page.request, 'ACAL1818 Soleil', { layout: true })
    await ouvrirAtelier(page, id, APPAREILS[1])
    await page.getByTestId('cal-etape-panneaux').click()
    const curseur = page.locator('.cal-pan-heure[aria-label="Heure du soleil"]').first()
    await curseur.scrollIntoViewIfNeeded()
    const boite = await curseur.boundingBox()
    expect(boite, 'curseur Heure du soleil monté').toBeTruthy()
    expect(boite.height, 'zone tactile du curseur').toBeGreaterThanOrEqual(44)
  } finally {
    await contexte.close()
  }
})

// ACAL1817 — le relevé de visite occupe la tablette (1180 × 820, tactile) : la carte du toit et les photos dans la colonne
// de gauche, les mesures dans celle de droite, la barre du bas sur toute la largeur ; à 390 px le relevé reste une seule
// colonne (la feuille du bas). Mesure DOM des boîtes : aucune moitié de l'écran n'est vide.
test('ACAL1817: relevé à 1180 × 820 — deux colonnes, barre du bas pleine largeur ; à 390 px une seule colonne', async ({ browser }) => {
  test.setTimeout(300_000)
  const contexte = await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true })
  try {
    const page = await contexte.newPage()
    await amorcerSession(page)
    const id = await calepinageParApi(page.request, 'ACAL1817 Relevé', { layout: true })
    const boites = () => page.evaluate(() => {
      const b = (sel) => {
        const r = document.querySelector(sel)?.getBoundingClientRect()
        return r ? { x: Math.round(r.x), y: Math.round(r.y), l: Math.round(r.width), h: Math.round(r.height) } : null
      }
      return {
        carte: b('[data-testid="releve-carte-toit"]'), photos: b('[data-testid="releve-photos"]'),
        mesures: b('[data-testid="releve-mesures"]'), pied: b('.cal-tel-pied'),
        vw: window.innerWidth, debordement: document.documentElement.scrollWidth - window.innerWidth,
      }
    })
    await page.goto(`/calepinage/${id}/releve`)
    await expect(page.getByTestId('releve-mesures')).toBeVisible({ timeout: 120_000 })
    const t = await boites()
    expect(t.carte.x, 'carte du toit : colonne de gauche').toBe(0)
    expect(t.carte.l, 'carte du toit : la moitié gauche').toBeGreaterThanOrEqual(t.vw / 2 - 2)
    expect(t.photos.x + t.photos.l, 'photos : dans la colonne de gauche').toBeLessThanOrEqual(t.vw / 2 + 2)
    expect(t.mesures.x, 'mesures : colonne de droite').toBeGreaterThanOrEqual(t.vw / 2 - 2)
    expect(t.pied.x, 'barre du bas : depuis le bord gauche').toBe(0)
    expect(t.pied.l, 'barre du bas : toute la largeur').toBe(t.vw)
    expect(t.debordement, 'défilement horizontal').toBeLessThanOrEqual(0)
    // À 390 px rien ne change : la feuille du bas, une colonne.
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.getByTestId('releve-poignee')).toBeVisible()
    const m = await boites()
    expect(m.mesures.x, 'mesures à 390 px : colonne unique').toBeLessThan(40)
    expect(m.debordement, 'défilement horizontal à 390 px').toBeLessThanOrEqual(0)
  } finally {
    await contexte.close()
  }
})

// Une case par taille (rejeu 14 : 1440 × 900, 1180 × 820, 820 × 1180, 390 × 844 et 390 × 664) : un rouge à une taille n'éteint
// pas les autres, et chaque taille a son propre budget de temps.
for (const taille of TAILLES_COUCHE) {
test(`ACAL1824: K-COUCHE-FIXE — rien ne recouvre consigne, réponse, commande, à ${taille.cle}`, async ({ page }) => {
  test.setTimeout(900_000)
  await carteRefusee(page.context())
  await page.context().addInitScript(sondeCarte) // la carte de l'atelier, pour projeter les sommets du toit
  await amorcerSession(page)
  const vide = await calepinageParApi(page.request, 'ACAL1824 Vide')
  const trace = await calepinageParApi(page.request, 'ACAL1824 Toit', { layout: true, cadre: true })
  const fautes = []
  const noter = noteur(fautes)
  // Atelier, étape Toit, avant le tracé : la consigne et « Terminer le tracé ».
  await ouvrirAtelier(page, vide, taille)
  await expect(page.locator('#rp9-etat-vide')).toBeVisible()
  noter('atelier Toit (avant le tracé)', taille, await recouverts(page, '#rp9-etat-vide, #rp9-finish'))

  // Atelier, toit posé : résumé, barre d'enregistrement, « Générer le devis », bouton de pied de l'étape.
  await ouvrirAtelier(page, trace, taille)
  await expect(page.getByTestId('cal-resume-panneaux')).toHaveText(/^[1-9]\d*\s+panneau/)
  noter('atelier Toit (toit posé)', taille, await recouverts(page, `[data-testid="cal-resume-atelier"], ${COMMANDES_ATELIER}`, { defiler: true }))
  noter('atelier Toit (toit cadré)', taille, await sommetsDuToitRecouverts(page))
  await page.getByTestId('cal-etape-panneaux').click()
  await expect(page.getByTestId('cal-etape-panneaux')).toHaveAttribute('aria-current', 'step')
  noter('atelier Panneaux', taille, await recouverts(page, COMMANDES_ATELIER, { defiler: true }))
  noter('atelier Panneaux (toit cadré)', taille, await sommetsDuToitRecouverts(page))

  // Horizon (Expert) : le message d'enregistrement ne recouvre pas la commande.
  await page.goto(`/calepinage/${trace}?onglet=horizon&mode=expert`)
  await expect(page.getByTestId('cal-horizon')).toBeVisible({ timeout: 120_000 })
  noter('Horizon', taille, await recouverts(page, '[data-testid="cal-horizon"] button, [data-testid="cal-horizon"] [role="status"]', { defiler: true }))

  // Relevé de visite : « Terminer le relevé » puis sa réponse, qui doit rester au-dessus de la barre du bas.
  await page.goto(`/calepinage/${trace}/releve`)
  await expect(page.getByTestId('releve-mesures')).toBeVisible({ timeout: 120_000 })
  const terminer = page.getByTestId('releve-terminer')
  await expect(terminer, 'le bouton « Terminer le relevé » est toujours dans le pied du relevé').toBeVisible()
  // ACAL1319 / D-ACAL-68 : en ligne et sans réserve, « Terminer » enregistre puis QUITTE le relevé (aucune réponse
  // à couvrir) ; la réponse qui reste en vue est celle du relevé gardé sur le téléphone, hors réseau.
  await page.context().setOffline(true)
  try {
    await terminer.click()
    await expect(page.getByTestId('releve-message')).toHaveText(/Relevé gardé/, { timeout: 60_000 })
    noter('relevé après Terminer', taille, await recouverts(page, '[data-testid="releve-message"], [data-testid="releve-terminer"]'))
  } finally {
    await page.context().setOffline(false)
  }
  // ACAL1810 : au retour du réseau le relevé gardé part seul. L'attendre ici vide la file : sans cela, le rejeu tombait
  // pendant le tour suivant et « Relevé envoyé. » remplaçait la réponse hors ligne de ce tour-là.
  await expect(page.getByTestId('releve-message')).toHaveText(/Relevé envoyé/, { timeout: 60_000 })

  // Vue client : messages et commandes de la page.
  await page.goto(`/calepinage/${trace}/client`)
  await expect(page.locator('[data-testid^="client-"]').first()).toBeVisible({ timeout: 120_000 })
  // La vue client se redessine à l'arrivée de ses données : mesurer une page au repos, pas un nœud en train d'être remplacé.
  await page.waitForLoadState('networkidle')
  noter('vue client', taille, await recouverts(page, '[data-testid^="client-"] button, [data-testid^="client-"][role="status"]:not(.sr-only), [data-testid="client-lien-raison"]:not(.sr-only), [data-testid="client-lien-raison-courte"]', { defiler: true }))
  expect(fautes, 'pièce fixe ou flottante qui recouvre une réponse, une consigne ou une commande').toEqual([])
})
}

// ACAL1824 (rejeu 14) — 390 × 664 AVEC un bandeau au-dessus de la carte, toit cadré posé par l'API : « Brouillon d'un autre
// poste » (≈ 40 px de carte) et « Site non localisé » (≈ 128 px). Même lecture `elementFromPoint` : le bandeau (ses
// commandes, son message), les commandes de l'atelier et chaque sommet du toit cadré.
test('ACAL1824: K-COUCHE-FIXE — 390 × 664 avec bandeau (carte de 40 et de 128 px), rien ne recouvre consigne, commande ni toit cadré', async ({ page }) => {
  test.setTimeout(900_000)
  await carteRefusee(page.context())
  await page.context().addInitScript(sondeCarte)
  await amorcerSession(page)
  const brouillon = await calepinageParApi(page.request, 'ACAL1824 Brouillon', { layout: true, cadre: true })
  await brouillonDunAutrePoste(page.request, brouillon)
  const sansSite = await calepinageParApi(page.request, 'ACAL1824 SansSite', { layout: true, cadre: true, sansSite: true })
  const taille = { cle: '390x664', largeur: 390, hauteur: 664 }
  const fautes = []
  const noter = noteur(fautes)
  for (const { ecran, id, bandeau } of [
    { ecran: 'bandeau « Brouillon non enregistré du » (carte de 40 px)', id: brouillon, bandeau: '[data-testid="cal-brouillon-reprendre"], [data-testid="cal-brouillon-ignorer"]' },
    { ecran: 'bandeau « Site non localisé » (carte de 128 px)', id: sansSite, bandeau: '[data-testid="pv-sans-gps"]' },
  ]) {
    await ouvrirAtelier(page, id, taille)
    await expect(page.locator(bandeau).first(), `${ecran} : le bandeau est posé`).toBeVisible({ timeout: 60_000 })
    await page.getByTestId('cal-etape-toit').click()
    await expect(page.getByTestId('cal-etape-toit')).toHaveAttribute('aria-current', 'step')
    noter(ecran, taille, await recouverts(page, `${bandeau}, ${COMMANDES_ATELIER}`, { defiler: true }))
    noter(`${ecran}, toit cadré`, taille, await sommetsDuToitRecouverts(page))
  }
  expect(fautes, 'pièce fixe ou flottante qui recouvre le bandeau, une commande ou le toit cadré').toEqual([])
})

// Lot 48 — SCÈNE COURTE au téléphone (390 × 664 avec bandeau : 40 à 128 px de scène utile). Les pièces posées sur la carte
// (pastille d'état, chiffres, puce du soleil, légende, lecteur, barre d'outils, légende des chaînes, « Raccorder
// automatiquement », rangée d'adresse) ne se recouvrent JAMAIS deux à deux (0 px²) et au moins la moitié du toit reste
// visible. Mesure DOM des boîtes et du toit projeté par la carte : jamais un pixel. `PIECES_LOT48` est la liste fermée.
const PIECES_LOT48 = {
  'état de la carte': '.cal-coque-statut',
  chiffres: '[data-testid="cal-sur-carte-resume"]',
  'puce du soleil': '.cal-carte-soleil .cal-soleil-puce',
  'légende du soleil': '.cal-carte-soleil .cal-pan-legende',
  'lecteur du soleil': '.cal-carte-soleil .cal-pan-lecteur',
  'barre d’outils': '.cal-coque-sur-carte .cal-barre-outils-carte',
  'légende des chaînes': '.cel-legende',
  'barre de raccordement': '.cal-coque-sur-carte .cel-barre',
  'rangée d’adresse': '#rp9-search',
  'consigne du tracé': '#rp9-etat-vide',
  // CI 50508888148 (390 × 664, brouillon) — le titre du tiroir replié captait le toucher de la puce du soleil : le tiroir est
  // une pièce mesurée comme les autres (il ne compte pas dans « pièces mesurées » : il est toujours là).
  tiroir: '.cal-panneau-etape[data-tiroir="1"]',
}
const TIROIR = 'tiroir'
// 390 × 844 (scène haute), 390 × 664 (moyenne, courte avec un bandeau), 390 × 500 (`courte` : la seule où le placement peut se dire trop petit).
const TAILLES_LOT48 = [
  { cle: '390x844', largeur: 390, hauteur: 844 },
  { cle: '390x664', largeur: 390, hauteur: 664 },
  { cle: '390x500', largeur: 390, hauteur: 500, courte: true },
]
async function piecesQuiSeRecouvrent(page) {
  const lues = await page.evaluate((pieces) => {
    const boites = []
    for (const [nom, css] of Object.entries(pieces)) {
      for (const el of document.querySelectorAll(css)) {
        if (el.closest('[hidden]')) continue
        const r = el.getBoundingClientRect()
        const vu = getComputedStyle(el)
        if (!(r.width > 0 && r.height > 0) || vu.visibility === 'hidden' || vu.display === 'none') continue
        boites.push({ nom, x: r.left, y: r.top, r: r.right, b: r.bottom })
      }
    }
    return boites
  }, PIECES_LOT48)
  const fautes = []
  for (let i = 0; i < lues.length; i += 1) {
    for (let j = i + 1; j < lues.length; j += 1) {
      const a = lues[i]
      const c = lues[j]
      const aire = Math.max(0, Math.min(a.r, c.r) - Math.max(a.x, c.x)) * Math.max(0, Math.min(a.b, c.b) - Math.max(a.y, c.y))
      if (aire > 0) fautes.push(`« ${a.nom} » et « ${c.nom} » se recouvrent sur ${Math.round(aire)} px²`)
    }
  }
  return { fautes, mesures: lues.filter((l) => l.nom !== TIROIR).length }
}
// Ce que le placement a publié et où sont la scène, la carte et le tiroir : joint à une faute de toit pour la lire sans trace.
async function diagnosticPlacement(page) {
  return page.evaluate(() => {
    const c = document.querySelector('.cal-coque')
    const r = (s) => { const b = document.querySelector(s)?.getBoundingClientRect(); return b ? `${Math.round(b.top)}-${Math.round(b.bottom)}` : '—' }
    return `libre ${c?.getAttribute('data-pl-libre') ?? '—'}, toit-min ${c?.getAttribute('data-pl-toit-min') ?? '—'}, scène ${r('#rp9-studio-scene')}, `
      + `carte ${r('#rp9-map')}, tiroir ${r('.cal-panneau-etape[data-tiroir="1"]')}, fenêtre ${window.innerHeight}, défilement ${Math.round(window.scrollY)}/${document.documentElement.scrollHeight}`
  })
}
// Le toit cadré (contour de l'API), grille 7 × 7 : `visibles` (la carte elle-même au-dessus), `sousLaCarte` (sous la légende ou le
// lecteur de la carte du soleil OUVERTE d'un toucher, rien d'autre : lot 52, choix 3), `autres` (ce qui cache le reste, nommé).
async function partDuToitVisible(page) {
  const contour = JSON.parse(readFileSync(SCHEMA_LAYOUT, 'utf8')).exemple.outline
  await expect.poll(() => page.evaluate(() => { const m = window.__carte440?.(); return Boolean(m) && !m.isMoving() }),
    { timeout: 60_000, intervals: [250] }).toBe(true)
  return page.evaluate((points) => {
    const m = window.__carte440()
    const zone = m.getContainer()
    const cadre = zone.getBoundingClientRect()
    const [lats, lngs, n] = [points.map((p) => p[0]), points.map((p) => p[1]), 7]
    const vu = { visibles: 0, sousLaCarte: 0, total: n * n, autres: [] }
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 1) {
        const lat = Math.min(...lats) + ((Math.max(...lats) - Math.min(...lats)) * (i + 0.5)) / n
        const lng = Math.min(...lngs) + ((Math.max(...lngs) - Math.min(...lngs)) * (j + 0.5)) / n
        const p = m.project([lng, lat])
        const dessus = document.elementFromPoint(cadre.left + p.x, cadre.top + p.y)
        if (dessus && zone.contains(dessus)) vu.visibles += 1
        else if (dessus?.closest('.cal-carte-soleil[data-ouvert="1"] > :is(.cal-pan-legende, .cal-pan-lecteur)')) vu.sousLaCarte += 1
        else vu.autres.push(dessus ? `${dessus.tagName.toLowerCase()}.${dessus.getAttribute('class') ?? ''}` : 'hors fenêtre')
      }
    }
    return { ...vu, autres: [...new Set(vu.autres)].join(' ; ') }
  }, contour)
}
// Lot 52 — « moitié du toit visible » : un point sous la carte du soleil OUVERTE par le test compte comme vu, tout autre cache compte.
// SI la coque porte `data-pl-trop-petit="1"` (390 × 500, elle grandit et défile), ALORS seulement cette garde saute ; 0 px² entre
// pièces (carte ouverte ∩ barre d'outils ou tiroir compris) et consigne et barre atteignables restent exigés. Jamais à 664 ni 844.
async function mesurerScene(page, ecran, taille, { toit = true, minimum = 1 } = {}) {
  const lieu = `${ecran} à ${taille.cle}`
  const { fautes, mesures } = await piecesQuiSeRecouvrent(page)
  const tropPetit = (await page.getByTestId('cal-coque').getAttribute('data-pl-trop-petit')) === '1'
  const horsDAtteinte = !tropPetit ? [] : await page.evaluate(() => ['#rp9-etat-vide', '.cal-coque-sur-carte .cal-barre-outils-carte'].filter((css) => {
    const el = [...document.querySelectorAll(css)].find((e) => e.getBoundingClientRect().height > 0 && getComputedStyle(e).visibility !== 'hidden')
    el?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    return el && (el.getBoundingClientRect().top < 0 || el.getBoundingClientRect().bottom > window.innerHeight)
  }))
  const vu = toit && !tropPetit ? await partDuToitVisible(page) : { visibles: 1, sousLaCarte: 0, total: 1 }
  return [
    ...(mesures < minimum ? [`${lieu} : ${mesures} pièce(s) mesurée(s), la garde n’a rien vérifié`] : []),
    ...fautes.map((f) => `${lieu} : ${f}`),
    ...(tropPetit && !taille.courte ? [`${lieu} : le placement se déclare trop petit (data-pl-trop-petit), jamais permis à 390 × 664 ni 390 × 844`] : []),
    ...horsDAtteinte.map((css) => `${lieu} : « ${css} » hors d’atteinte, coque trop petite défilée`),
    ...((vu.visibles + vu.sousLaCarte) * 2 < vu.total ? [`${lieu} : ${vu.visibles}/${vu.total} points du toit visibles + ${vu.sousLaCarte} sous la carte du soleil ouverte (moins de la moitié, placement pas déclaré trop petit), le reste sous ${vu.autres} — ${await diagnosticPlacement(page)}`] : []),
  ]
}

test('Lot 48: scène courte — Toit, Panneaux et Électrique à 390 × 844, 664 et 500, aucune pièce ne se recouvre, la moitié du toit reste visible sauf placement déclaré trop petit', { tag: '@webkit' }, async ({ page }) => {
  test.setTimeout(1_200_000)
  await carteRefusee(page.context())
  await page.context().addInitScript(sondeCarte)
  await amorcerSession(page)
  const trace = await calepinageParApi(page.request, 'Lot48 Etapes', { layout: true, cadre: true })
  const fautes = []
  for (const taille of TAILLES_LOT48) {
    await ouvrirAtelier(page, trace, taille)
    await expect(page.getByTestId('cal-resume-panneaux')).toHaveText(/^[1-9]\d*\s+panneau/)
    for (const etape of ['toit', 'panneaux', 'electrique']) {
      await page.getByTestId(`cal-etape-${etape}`).click()
      await expect(page.getByTestId(`cal-etape-${etape}`)).toHaveAttribute('aria-current', 'step')
      if (etape === 'panneaux') await expect(page.getByTestId('cal-carte-soleil')).toBeVisible()
      if (etape === 'toit') await expect(page.locator('.cal-coque-sur-carte .cal-barre-outils-carte')).toBeVisible()
      fautes.push(...await mesurerScene(page, etape, taille))
      // Scène courte : la carte du soleil est repliée en puce ; au toucher la légende et le lecteur s'ouvrent, puis se referment.
      const puce = page.locator('.cal-carte-soleil .cal-soleil-puce')
      if (etape === 'panneaux' && await puce.isVisible()) {
        await puce.click()
        await expect(puce).toHaveAttribute('aria-expanded', 'true')
        fautes.push(...await mesurerScene(page, 'panneaux (puce ouverte)', taille))
        await puce.click()
        await expect(puce).toHaveAttribute('aria-expanded', 'false')
      }
    }
  }
  expect(fautes, 'pièces qui se recouvrent, toit à moitié caché sans placement déclaré trop petit, ou déclaré trop petit à 664 / 844').toEqual([])
})

// Lot 48 — « Brouillon non enregistré du » : un brouillon SERVEUR du même compte (contrat calepinage_brouillon.json : `PUT
// calepinages/<id>/brouillon/` avec l'empreinte « document » sur laquelle l'atelier ouvre), jamais écrit par ce navigateur
// (stockage vide) ; l'atelier ouvre alors avec le bandeau de reprise au-dessus de la carte.
async function brouillonDunAutrePoste(request, id) {
  const T = { timeout: 120_000 }
  const lu = await lireJson(await request.get(`${CAL}/calepinages/${id}/layout/`, T), 'layout (empreinte)')
  await lireJson(await request.put(`${CAL}/calepinages/${id}/brouillon/`, {
    ...T,
    data: { layout: { schema_version: 2, zones: [{ id: 1 }] }, horodatage: new Date().toISOString(), base_empreinte: lu.empreinte_document || '' },
  }), 'brouillon serveur')
}

test('Lot 48: bandeau « Brouillon non enregistré du », étape Toit à 390 × 664 et 390 × 500, et avec un toit cadré à 664 — aucune pièce ne se recouvre, la rangée d’adresse ne recouvre ni la barre d’outils ni le bandeau', { tag: '@webkit' }, async ({ page }) => {
  test.setTimeout(1_200_000)
  await carteRefusee(page.context())
  await page.context().addInitScript(sondeCarte)
  await amorcerSession(page)
  const vide = await calepinageParApi(page.request, 'Lot48 Brouillon')
  const avecToit = await calepinageParApi(page.request, 'Lot48 BrouillonToit', { layout: true, cadre: true })
  for (const id of [vide, avecToit]) await brouillonDunAutrePoste(page.request, id)
  const fautes = []
  for (const [id, taille] of [[vide, TAILLES_LOT48[1]], [vide, TAILLES_LOT48[2]], [avecToit, TAILLES_LOT48[1]]]) {
    await ouvrirAtelier(page, id, taille)
    const bandeau = page.getByTestId('cal-brouillon-bandeau')
    await expect(bandeau, 'le bandeau « Brouillon non enregistré du » est posé').toBeVisible({ timeout: 60_000 })
    await expect(bandeau).toContainText('Brouillon non enregistré du')
    await page.getByTestId('cal-etape-toit').click()
    await expect(page.getByTestId('cal-etape-toit')).toHaveAttribute('aria-current', 'step')
    if (id === avecToit) { fautes.push(...await mesurerScene(page, 'Toit cadré avec bandeau', taille, { toit: false })); continue }
    await expect(page.locator('#rp9-search'), 'étape Toit sans toit tracé : la rangée d’adresse est posée').toBeVisible()
    fautes.push(...await mesurerScene(page, 'Toit avec bandeau', taille, { toit: false, minimum: 2 }))
    // Le bandeau garde ses deux boutons à 44 px et la rangée d'adresse ne passe pas sous lui.
    for (const bouton of ['cal-brouillon-reprendre', 'cal-brouillon-ignorer']) {
      const b = await page.getByTestId(bouton).boundingBox()
      if (b.height < 44) fautes.push(`« ${bouton} » à ${taille.cle} : ${Math.round(b.height)} px de haut (minimum 44)`)
    }
    const haut = await bandeau.boundingBox()
    const adresse = await page.locator('#rp9-search').boundingBox()
    if (adresse.y < haut.y + haut.height) fautes.push(`la rangée d’adresse (y ${Math.round(adresse.y)}) recouvre le bandeau (bas ${Math.round(haut.y + haut.height)}) à ${taille.cle}`)
  }
  expect(fautes, 'rangée d’adresse, barre d’outils et bandeau du brouillon qui se recouvrent, ou placement trop petit à 664').toEqual([])
})

// Lot 48 — « Site non localisé » : le lead n'a pas de coordonnées et personne n'a localisé le site (bandeau `pv-sans-gps` au-dessus
// de la carte, bande d'imagerie sous lui) ; à 390 × 664 il ne reste que ~128 px de carte. L'état est posé par l'API (lead sans
// coordonnées, `siteLocalise: null`), jamais par un numéro de calepinage. 0 px² entre pièces ; avec un toit, moitié du toit (7 × 7) à découvert.
test('Lot 48: bandeau « Site non localisé », étape Toit à 390 × 664 et 390 × 500 — aucune pièce ne se recouvre, la moitié du toit reste visible sauf placement déclaré trop petit', { tag: '@webkit' }, async ({ page }) => {
  test.setTimeout(900_000)
  await carteRefusee(page.context())
  await page.context().addInitScript(sondeCarte)
  await amorcerSession(page)
  const vide = await calepinageParApi(page.request, 'Lot48 SansSite')
  const avecToit = await calepinageParApi(page.request, 'Lot48 SansSiteToit', { layout: true, cadre: true, sansSite: true })
  const fautes = []
  for (const [id, toit] of [[vide, false], [avecToit, true]]) {
    for (const taille of TAILLES_LOT48.slice(1)) {
      await ouvrirAtelier(page, id, taille)
      await expect(page.getByTestId('pv-sans-gps').filter({ hasText: toit ? 'au centre de Casablanca, pas sur le toit tracé' : 'Position approximative : centre de Casablanca' }), 'le bandeau du site non localisé est posé').toBeVisible({ timeout: 60_000 })
      await page.getByTestId('cal-etape-toit').click()
      await expect(page.getByTestId('cal-etape-toit')).toHaveAttribute('aria-current', 'step')
      fautes.push(...await mesurerScene(page, `Site non localisé${toit ? ' avec toit' : ''}`, taille, { toit }))
    }
  }
  expect(fautes, 'pièces qui se recouvrent sous « Site non localisé », toit à moitié caché sans placement déclaré trop petit, ou déclaré trop petit à 664').toEqual([])
})

// ACAL2118 (rejeu 14) — la cible de 44 px de la poignée du tiroir captait des touchers jusqu'à 14 px AU-DESSUS du tiroir (sur la
// carte). `elementFromPoint` au centre de la poignée : de 1 à 14 px au-dessus du bord haut du tiroir ce n'est PAS la poignée,
// 10 px dessous c'est elle ; et la rangée suivante (« Voir les résultats ») reste atteignable sous la poignée.
test('ACAL2118: poignée du tiroir à 390 × 664 — aucun toucher capté au-dessus du tiroir, la poignée répond à l’intérieur', async ({ page }) => {
  test.setTimeout(600_000)
  await carteRefusee(page.context())
  await amorcerSession(page)
  const id = await calepinageParApi(page.request, 'Lot48 Poignee', { layout: true, cadre: true })
  await ouvrirAtelier(page, id, { cle: '390x664', largeur: 390, hauteur: 664 })
  await expect(page.getByTestId('cal-resume-panneaux')).toHaveText(/^[1-9]\d*\s+panneau/)
  const fautes = []
  for (const etape of ['toit', 'panneaux']) {
    await page.getByTestId(`cal-etape-${etape}`).click()
    await expect(page.getByTestId(`cal-etape-${etape}`)).toHaveAttribute('aria-current', 'step')
    const poignee = page.locator('.cal-panneau-etape[data-tiroir="1"] .cal-tiroir-poignee')
    await expect(poignee, `étape ${etape} : la poignée est posée`).toBeVisible()
    const lues = await page.evaluate(() => {
      const t = document.querySelector('.cal-panneau-etape[data-tiroir="1"]').getBoundingClientRect()
      const h = document.querySelector('.cal-panneau-etape[data-tiroir="1"] .cal-tiroir-poignee').getBoundingClientRect()
      const x = h.left + h.width / 2
      const touche = (y) => {
        const el = document.elementFromPoint(x, y)
        return Boolean(el?.closest?.('.cal-tiroir-poignee'))
      }
      const dehors = []
      for (let d = 1; d <= 14; d += 1) if (touche(t.top - d)) dehors.push(d)
      return { haut: t.top, dehors, dedans: touche(t.top + 10) }
    })
    if (lues.dehors.length) fautes.push(`étape ${etape} : la poignée capte le toucher ${lues.dehors.join(', ')} px au-dessus du tiroir (haut ${Math.round(lues.haut)})`)
    if (!lues.dedans) fautes.push(`étape ${etape} : la poignée ne capte plus le toucher 10 px sous le haut du tiroir`)
  }
  expect(fautes, 'cible de la poignée hors du tiroir, ou poignée muette dedans').toEqual([])
})

// Lot 48 / ACAL2121 — la cote d'un obstacle (étiquette « L × l m », dessinée par la scène 3D : aucun nœud du DOM) passait sous la
// carte du soleil. Repliée en puce, la carte du soleil ne tient plus qu'un coin de 44 px : ni la légende ni le lecteur ne sont
// peints sur la scène (0 px²), l'étiquette n'a plus rien au-dessus d'elle que la puce. Mesure DOM des boîtes de la carte du soleil.
// Lot 49 — la puce n'est plus liée à une hauteur d'écran mais au placement : la scène est rendue courte par le bandeau du
// brouillon à 390 × 664 puis 390 × 560 (boîte plus courte que la carte ouverte), où le placement replie la carte du soleil.
test('Lot 48: ACAL2121 — scène courte, la carte du soleil repliée ne tient qu’un coin de 44 px de la carte', { tag: '@webkit' }, async ({ page }) => {
  test.setTimeout(600_000)
  await carteRefusee(page.context())
  await amorcerSession(page)
  const id = await calepinageParApi(page.request, 'Lot48 Cote', { layout: true, cadre: true })
  await brouillonDunAutrePoste(page.request, id)
  const puce = page.locator('.cal-carte-soleil .cal-soleil-puce')
  for (const hauteur of [664, 560]) {
    await ouvrirAtelier(page, id, { cle: `390x${hauteur}`, largeur: 390, hauteur })
    await expect(page.getByTestId('cal-brouillon-bandeau')).toBeVisible({ timeout: 60_000 })
    await page.getByTestId('cal-etape-panneaux').click()
    await expect(page.getByTestId('cal-etape-panneaux')).toHaveAttribute('aria-current', 'step')
    await expect(page.locator('.cal-coque'), `390 × ${hauteur} : le placement replie la carte du soleil`).toHaveAttribute('data-pl-soleil', 'puce')
    await expect(puce, 'scène courte : la puce du soleil est posée').toBeVisible()
    for (const piece of ['legende', 'lecteur']) await expect(page.locator(`.cal-carte-soleil .cal-pan-${piece}`), `carte repliée : « ${piece} » n’est pas peint`).toBeHidden()
    const boite = await puce.boundingBox()
    expect({ largeur: boite.width <= 120, hauteur: boite.height >= 44 && boite.height <= 48 }, `puce : ${boite.width} × ${boite.height} px (au plus 120 de large, 44 à 48 de haut)`).toEqual({ largeur: true, hauteur: true })
    // Lot 52 (choix 3) — un toucher l'ouvre TOUJOURS, même sans place pour une bande (boîte courte) : par-dessus le toit s'il le faut,
    // jamais sur la barre d'outils (absente à l'étape Panneaux) ni sur la poignée du tiroir, jamais SOUS le bandeau d'alerte (lot 53) ; un second la referme.
    await puce.click()
    await expect(page.locator('.cal-carte-soleil .cal-pan-lecteur'), 'un toucher ouvre la carte, quelle que soit la place').toBeVisible()
    await expect(puce).toHaveAttribute('aria-expanded', 'true')
    const surLesGestes = await page.evaluate(() => {
      const r = (s) => document.querySelector(s)?.getBoundingClientRect(), carte = ['.cal-carte-soleil .cal-pan-lecteur', '.cal-carte-soleil .cal-pan-legende'].map(r).filter((b) => b?.height > 0)
      const sur = (g) => (g ? Math.round(carte.reduce((t, c) => t + Math.max(0, Math.min(c.right, g.right) - Math.max(c.left, g.left)) * Math.max(0, Math.min(c.bottom, g.bottom) - Math.max(c.top, g.top)), 0)) : 'absente')
      const ecran = { left: 0, top: 0, right: innerWidth, bottom: innerHeight }, bandeau = r('.cal-coque-alertes'), dans = (a, b) => ({ left: Math.max(a.left, b.left), right: Math.min(a.right, b.right), top: Math.max(a.top, b.top), bottom: Math.min(a.bottom, b.bottom) })
      const vise = (z) => { if (z.right - z.left < 1 || z.bottom - z.top < 1) return null; const e = document.elementFromPoint((z.left + z.right) / 2, (z.top + z.bottom) / 2); return e?.closest('.cal-carte-soleil') ? 'carte' : e?.closest('.cal-coque-alertes') ? 'bandeau' : `${e?.tagName}.${e?.classList?.[0]}` }
      return { outils: sur(r('.cal-coque-sur-carte .cal-barre-outils-carte')), poignee: sur(r('.cal-panneau-etape[data-tiroir="1"] .cal-tiroir-poignee')), bandeau: bandeau?.height > 0, sousBandeau: sur(bandeau), points: carte.flatMap((c) => [vise(dans(c, ecran)), bandeau?.height > 0 ? vise(dans(dans(c, bandeau), ecran)) : null]).filter(Boolean) }
    })
    expect({ outils: [0, 'absente'].includes(surLesGestes.outils), poignee: surLesGestes.poignee }, `carte ouverte ∩ barre d’outils : ${surLesGestes.outils} px² ; ∩ poignée du tiroir (px²)`).toEqual({ outils: true, poignee: 0 })
    expect({ bandeau: surLesGestes.bandeau, points: surLesGestes.points }, `390 × ${hauteur}, carte ouverte ∩ bandeau d’alerte : ${surLesGestes.sousBandeau} px² ; elementFromPoint au centre de chaque pièce et de sa part sur le bandeau`).toEqual({ bandeau: true, points: surLesGestes.points.length ? surLesGestes.points.map(() => 'carte') : ['carte'] })
    await puce.click()
    await expect(puce, 'un second toucher la referme').toHaveAttribute('aria-expanded', 'false')
    await expect(page.locator('.cal-carte-soleil .cal-pan-lecteur'), 'refermée : le lecteur n’est plus peint').toBeHidden()
  }
})

// ACAL2111 / D-ACAL-290 (confirmée le 19/12/2026) — pendant le tracé du toit, la carte Soleil est CACHÉE au téléphone
// (390 × 664) ; sur ordinateur elle reste montrée (témoin : sans lui « cachée » serait vraie d'une carte jamais rendue).
test('ACAL2111: D-ACAL-290 — la carte Soleil est cachée au téléphone pendant le tracé, montrée sur ordinateur', async ({ page }) => {
  test.setTimeout(420_000)
  await carteRefusee(page.context())
  await amorcerSession(page)
  const id = await calepinageParApi(page.request, 'ACAL2111 Soleil') // aucun toit : le tracé est à faire
  const soleil = page.getByTestId('cal-toit-soleil')
  await ouvrirAtelier(page, id, { cle: '1440x900', largeur: 1440, hauteur: 900 })
  await expect(page.locator('#rp9-etat-vide'), 'tracé en cours : la consigne est posée').toBeVisible()
  await expect(soleil, 'ordinateur : la carte Soleil est montrée').toBeVisible()
  await ouvrirAtelier(page, id, { cle: '390x664', largeur: 390, hauteur: 664 })
  await expect(page.locator('#rp9-etat-vide'), 'tracé en cours : la consigne est posée').toBeVisible()
  await expect(page.getByTestId('cal-etape-toit')).toHaveAttribute('aria-current', 'step')
  await expect(soleil, 'téléphone : la carte Soleil n’est pas peinte pendant le tracé').toBeHidden()
  expect(await page.getByTestId('cal-toit-soleil').count(), 'la carte est rendue dans le DOM, cachée par la feuille').toBe(1)
})

// ════════════════════════════════════════════════════════════════════════════
// Lot 49 « téléphone » — UN placement (cadrageZoneLibre.js::placementTelephone, publié par BandeauxCoque.jsx) : à 390 × 664 et
// 390 × 844, étapes Toit / Panneaux / Électrique, simulation fraîche, périmée, en cours et absente, avec le bandeau
// « Brouillon non enregistré du », et une adresse longue sans toit (étape Toit) : 0 px² entre deux pièces de l'atelier,
// entre une pièce et le toit cadré, entre une pièce et une étiquette de la scène (`window.__rp9EtiquettesEcran()`, rouge si
// elle manque) ; le toit cadré fait au moins TOIT_MIN_PX sur son plus grand côté, sinon le placement a tout replié
// (`data-pl-toit-min="0"` et aucune pièce repliable encore posée). Chromium, puis WebKit lancé dans la spec s'il est installé.
// ════════════════════════════════════════════════════════════════════════════
const TOIT_MIN_LOT49 = 96 // cadrageZoneLibre.js::TOIT_MIN_PX
const PIECES_LOT49 = {
  'état de la carte': '#rp9-studio-scene > .cal-coque-statut',
  'rangée d’adresse': '#rp9-search',
  'bulle de consigne': '.cal-coque-sur-carte .cal-toit-bulle',
  chiffres: '.cal-coque-sur-carte :is([data-testid="cal-sur-carte-resume"], .cal-sur-carte-resume, .cal-pan-puce, .cel-pastille)',
  'légende des chaînes': '.cal-coque-sur-carte .cel-legende',
  'barre d’outils': '.cal-coque-sur-carte .cal-barre-outils-carte',
  'barre de raccordement': '.cal-coque-sur-carte .cel-barre',
  'lecteur du soleil': '.cal-carte-soleil .cal-pan-lecteur',
  'carte du soleil': '.cal-carte-soleil .cal-pan-legende',
  'puce du soleil': '.cal-carte-soleil .cal-soleil-puce',
  tiroir: '.cal-panneau-etape[data-tiroir="1"]', // CI 50508888148 : son titre captait le toucher de la puce du soleil
}
// La consigne du tracé ne se replie jamais (CI 50508888148, cadrageZoneLibre.js::ORDRE_DE_REPLI).
const REPLIABLES_LOT49 = ['bulle', 'legende', 'soleil', 'statut', 'resume', 'lecteur', 'adresse']
const ADRESSE_LONGUE = 'Lotissement des Jardins de la Corniche, immeuble 12, entrée B, appartement 47, boulevard de la Corniche, quartier Aïn Diab, 20180 Casablanca'
const SIMULATIONS_LOT49 = ['fraiche', 'perimee', 'en_cours', 'absente']

// La simulation est fabriquée par la route `resultat/` (comme carteRefusee pour la carte) : fraîche (`simulation_perimee`
// faux, rien en file), périmée (`simulation_perimee` vrai : le résumé gagne « Simulation à refaire… »), en cours
// (`simulation_automatique.en_cours`), absente (404, aucun résultat). `etat.simulation` est lu à chaque requête.
async function simulationParRoute(context, etat) {
  await context.route(/\/calepinages\/\d+\/resultat\/(\?.*)?$/, async (route) => {
    if (etat.simulation === 'absente') {
      await route.fulfill({ status: 404, contentType: 'application/json', body: '{"detail":"Aucun résultat."}' })
      return
    }
    const reelle = await route.fetch().catch(() => null) // nul : le cas s’est fini avec la requête en vol
    if (!reelle) return route.abort().catch(() => {})
    const corps = await reelle.json().catch(() => ({}))
    const auto = corps?.simulation_automatique || {}
    if (etat.simulation === 'perimee') Object.assign(corps, { simulation_perimee: true, simulation_automatique: { ...auto, en_cours: false } })
    if (etat.simulation === 'fraiche') Object.assign(corps, { simulation_perimee: false, simulation_automatique: { ...auto, en_cours: false } })
    if (etat.simulation === 'en_cours') Object.assign(corps, { simulation_perimee: false, simulation_automatique: { ...auto, en_cours: true } })
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(corps) })
  })
}

async function mesurerLot49(page, nom, { toit }) {
  const contour = toit ? JSON.parse(readFileSync(SCHEMA_LAYOUT, 'utf8')).exemple.outline : null
  return page.evaluate(({ pieces, nom, contour, minimum, repliables }) => {
    const fautes = []
    const coque = document.querySelector('.cal-coque')
    if (coque?.getAttribute('data-pl') !== '1') return [`${nom} : le placement du téléphone n’est pas publié (data-pl)`]
    // Lot 52 (choix 3) : la carte du soleil ouverte d'un toucher peut couvrir le toit et ses étiquettes, jamais une autre pièce.
    const ouverte = Boolean(document.querySelector('.cal-carte-soleil[data-ouvert="1"]'))
    const surLeToit = (p) => !(ouverte && (p.n === 'lecteur du soleil' || p.n === 'carte du soleil'))
    const vues = []
    for (const [n, css] of Object.entries(pieces)) {
      for (const el of document.querySelectorAll(css)) {
        if (el.closest('[hidden]') || vues.some((v) => v.el === el)) continue
        const r = el.getBoundingClientRect()
        const vu = getComputedStyle(el)
        if (!(r.width > 0 && r.height > 0) || vu.visibility === 'hidden' || vu.display === 'none') continue
        vues.push({ n, el, x: r.left, y: r.top, r: r.right, b: r.bottom })
      }
    }
    if (!vues.some((v) => v.n !== 'tiroir')) fautes.push(`${nom} : aucune pièce mesurée, la garde n’a rien vérifié`)
    const aire = (a, c) => Math.max(0, Math.min(a.r, c.r) - Math.max(a.x, c.x)) * Math.max(0, Math.min(a.b, c.b) - Math.max(a.y, c.y))
    for (let i = 0; i < vues.length; i += 1) {
      for (let j = i + 1; j < vues.length; j += 1) {
        const a = vues[i]
        const c = vues[j]
        if (a.el.contains(c.el) || c.el.contains(a.el)) continue
        const s = aire(a, c)
        if (s > 0) fautes.push(`${nom} : « ${a.n} » et « ${c.n} » se recouvrent sur ${Math.round(s)} px²`)
      }
    }
    if (typeof window.__rp9EtiquettesEcran !== 'function') fautes.push(`${nom} : window.__rp9EtiquettesEcran n’existe pas, les étiquettes de la scène ne sont pas mesurées`)
    else {
      for (const e of window.__rp9EtiquettesEcran() || []) {
        const b = { x: e.x, y: e.y, r: e.x + e.largeur, b: e.y + e.hauteur }
        for (const p of vues.filter(surLeToit)) {
          const s = aire(p, b)
          if (s > 0) fautes.push(`${nom} : « ${p.n} » recouvre l’étiquette « ${e.texte} » sur ${Math.round(s)} px²`)
        }
      }
    }
    if (contour) {
      const m = window.__carte440?.()
      if (!m) return [...fautes, `${nom} : carte introuvable (__carte440)`]
      if (m.isMoving()) return [...fautes, `${nom} : carte encore en mouvement`]
      const cadre = m.getContainer().getBoundingClientRect()
      const pts = contour.map(([lat, lng]) => m.project([lng, lat]))
      const t = {
        x: cadre.left + Math.min(...pts.map((p) => p.x)), r: cadre.left + Math.max(...pts.map((p) => p.x)),
        y: cadre.top + Math.min(...pts.map((p) => p.y)), b: cadre.top + Math.max(...pts.map((p) => p.y)),
      }
      for (const p of vues.filter(surLeToit)) {
        const s = aire(p, t)
        if (s > 0) fautes.push(`${nom} : « ${p.n} » recouvre le toit cadré sur ${Math.round(s)} px² (libre ${coque.getAttribute('data-pl-libre')}, toit-min ${coque.getAttribute('data-pl-toit-min')})`)
      }
      const cote = Math.max(t.r - t.x, t.b - t.y)
      if (cote < minimum) {
        if (coque.getAttribute('data-pl-toit-min') !== '0') fautes.push(`${nom} : toit cadré de ${Math.round(t.r - t.x)} × ${Math.round(t.b - t.y)} px (minimum ${minimum} px), le placement dit qu’il tient`)
        // Carte du soleil ouverte d'un toucher : elle et son lecteur restent posés (le toit rétrécit, annoncé par le placement).
        for (const r of repliables.filter((x) => !(ouverte && (x === 'soleil' || x === 'lecteur')))) {
          const etat = coque.getAttribute(`data-pl-${r}`)
          if (etat === 'posee' || etat === 'compacte') fautes.push(`${nom} : toit de ${Math.round(cote)} px alors que « ${r} » reste ${etat}`)
        }
      }
    }
    return fautes
  }, { pieces: PIECES_LOT49, nom, contour, minimum: TOIT_MIN_LOT49, repliables: REPLIABLES_LOT49 })
}

// Mesure rejouée jusqu'à ce que la scène soit posée (le recadrage suit le placement d'une image) ; garde la dernière lecture.
async function fautesLot49(page, nom, options) {
  let derniere = []
  try {
    await expect.poll(async () => { derniere = await mesurerLot49(page, nom, options); return derniere },
      { timeout: 30_000, intervals: [250, 500, 1000] }).toEqual([])
  } catch { /* la dernière lecture porte les fautes */ }
  return derniere
}

async function parcourirLot49(page, nom, { toit, etapes }) {
  const fautes = []
  if (toit) await expect(page.getByTestId('cal-resume-panneaux')).toHaveText(/^[1-9]\d*\s+panneau/, { timeout: 120_000 })
  for (const etape of etapes) {
    await page.getByTestId(`cal-etape-${etape}`).click()
    await expect(page.getByTestId(`cal-etape-${etape}`)).toHaveAttribute('aria-current', 'step')
    fautes.push(...await fautesLot49(page, `${nom}, ${etape}`, { toit }))
    const puce = page.locator('.cal-carte-soleil .cal-soleil-puce')
    if (etape === 'panneaux' && await puce.isVisible()) {
      await puce.click()
      await expect(puce).toHaveAttribute('aria-expanded', 'true')
      fautes.push(...await fautesLot49(page, `${nom}, panneaux (carte du soleil ouverte)`, { toit }))
      await puce.click()
      await expect(puce).toHaveAttribute('aria-expanded', 'false')
    }
  }
  return fautes
}

// Le bandeau du brouillon à 390 px : titre entier (jamais tronqué), boutons dans l'écran et à 44 px.
async function bandeauBrouillonLot49(page, nom) {
  return page.evaluate((nom) => {
    const fautes = []
    const bandeau = document.querySelector('[data-testid="cal-brouillon-bandeau"]')
    if (!bandeau) return [`${nom} : bandeau du brouillon absent`]
    const titre = bandeau.querySelector('.cal-brouillon-titre')
    if (!titre) fautes.push(`${nom} : titre du bandeau introuvable`)
    else if (titre.scrollWidth > titre.clientWidth + 1 || getComputedStyle(titre).textOverflow === 'ellipsis') fautes.push(`${nom} : titre du bandeau tronqué (${titre.scrollWidth} > ${titre.clientWidth} px)`)
    for (const id of ['cal-brouillon-reprendre', 'cal-brouillon-ignorer']) {
      const b = document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect()
      if (!b) { fautes.push(`${nom} : « ${id} » absent`); continue }
      if (b.left < 0 || b.right > window.innerWidth) fautes.push(`${nom} : « ${id} » sort de l’écran (${Math.round(b.left)} → ${Math.round(b.right)} sur ${window.innerWidth})`)
      if (b.height < 44) fautes.push(`${nom} : « ${id} » ${Math.round(b.height)} px de haut (minimum 44)`)
    }
    return fautes
  }, nom)
}

async function jouerLot49(page, taille, ids) {
  const context = page.context()
  const etat = { simulation: 'fraiche' }
  await carteRefusee(context)
  await simulationParRoute(context, etat)
  await context.addInitScript(sondeCarte)
  const fautes = []
  for (const simulation of SIMULATIONS_LOT49) {
    etat.simulation = simulation
    await ouvrirAtelier(page, ids.toit, taille)
    fautes.push(...await parcourirLot49(page, `${taille.cle}, simulation ${simulation}`, { toit: true, etapes: ['toit', 'panneaux', 'electrique'] }))
  }
  etat.simulation = 'fraiche'
  await ouvrirAtelier(page, ids.brouillon, taille)
  await expect(page.getByTestId('cal-brouillon-bandeau'), 'le bandeau « Brouillon non enregistré du » est posé').toBeVisible({ timeout: 60_000 })
  fautes.push(...await bandeauBrouillonLot49(page, `${taille.cle}, brouillon`))
  fautes.push(...await parcourirLot49(page, `${taille.cle}, brouillon`, { toit: true, etapes: ['toit', 'panneaux', 'electrique'] }))
  await ouvrirAtelier(page, ids.adresse, taille)
  await expect(page.locator('#rp9-search'), 'étape Toit sans toit : la rangée d’adresse est posée').toBeVisible()
  fautes.push(...await parcourirLot49(page, `${taille.cle}, adresse longue sans toit`, { toit: false, etapes: ['toit'] }))
  return fautes
}

for (const taille of [{ cle: '390x664', largeur: 390, hauteur: 664 }, { cle: '390x844', largeur: 390, hauteur: 844 }]) {
  test(`Lot 49: placement du téléphone à ${taille.largeur} × ${taille.hauteur} — Toit, Panneaux, Électrique, quatre états de simulation, brouillon, adresse longue : 0 px² entre pièces, toit et étiquettes, toit d’au moins 96 px (Chromium puis WebKit)`, async ({ page, playwright, browserName }, testInfo) => {
    test.skip(browserName !== 'chromium', 'le cas lance WebKit lui-même après Chromium')
    test.setTimeout(3_600_000)
    await amorcerSession(page)
    const ids = {
      toit: await calepinageParApi(page.request, 'Lot49 Toit', { layout: true, cadre: true }),
      brouillon: await calepinageParApi(page.request, 'Lot49 Brouillon', { layout: true, cadre: true }),
      adresse: await calepinageParApi(page.request, 'Lot49 Adresse', { adresse: ADRESSE_LONGUE }),
    }
    await brouillonDunAutrePoste(page.request, ids.brouillon)
    const fautes = (await jouerLot49(page, taille, ids)).map((f) => `Chromium ${f}`)
    let webkit = null
    try { webkit = await playwright.webkit.launch() } catch { webkit = null }
    if (!webkit) testInfo.annotations.push({ type: 'webkit', description: 'navigateur WebKit non installé : seul Chromium a été mesuré' })
    else {
      const contexte = await webkit.newContext({ ...playwright.devices['iPhone 13'], baseURL: testInfo.project.use.baseURL, storageState: testInfo.project.use.storageState })
      try {
        const pageWebkit = await contexte.newPage()
        await amorcerSession(pageWebkit)
        fautes.push(...(await jouerLot49(pageWebkit, taille, ids)).map((f) => `WebKit ${f}`))
      } finally { await contexte.close(); await webkit.close() }
    }
    expect(fautes, 'pièces de l’atelier qui se recouvrent, recouvrent le toit ou une étiquette, toit sous le minimum, bandeau du brouillon tronqué').toEqual([])
  })
}

// Rejeu 18 (code 619773feb, mêmes valeurs en Chromium et WebKit) — garde de classe : la pile de zoom (« + », « − », puce plein
// écran) et la boussole étaient hors du placement. 390 × 664, simulation périmée, bandeaux : la pile couvrait la barre
// d'outils (44 × 25, 44 × 31) et le tiroir la coupait (44 × 5) ; 820 × 1180 : le résumé couvrait « + » et « − » (44 × 44) et la
// boussole (44 × 29), la consigne mordait la pile (13 × 12). Chaque commande de la pile se mesure contre chaque pièce de la
// scène, la consigne du tracé et le tiroir : 0 px² (cadrageZoneLibre.js::placementPile).
const PILE_REJEU18 = {
  '« + » du zoom': '.maplibregl-ctrl-top-right .maplibregl-ctrl-zoom-in',
  '« − » du zoom': '.maplibregl-ctrl-top-right .maplibregl-ctrl-zoom-out',
  'puce plein écran': '.cal-carte-plein-ecran',
  boussole: '#rp9-compass',
}
const PIECES_REJEU18 = { ...PIECES_LOT49, 'consigne du tracé': '#rp9-studio-scene #rp9-etat-vide' }

async function mesurerPileRejeu18(page, nom) {
  return page.evaluate(({ pile, pieces, nom }) => {
    const coque = document.querySelector('.cal-coque')
    if (!coque?.hasAttribute('data-pile')) return [`${nom} : la place de la pile n’est pas publiée (data-pile)`]
    const vues = (table) => Object.entries(table).flatMap(([n, css]) => [...document.querySelectorAll(css)].flatMap((el) => {
      const r = el.getBoundingClientRect()
      const vu = getComputedStyle(el)
      if (el.closest('[hidden]') || !(r.width > 0 && r.height > 0) || vu.visibility === 'hidden' || vu.display === 'none') return []
      return [{ n, el, x: r.left, y: r.top, r: r.right, b: r.bottom }]
    }))
    const commandes = vues(pile)
    const fautes = []
    if (coque.getAttribute('data-pile') !== 'masquee' && !commandes.some((c) => c.n === '« + » du zoom')) fautes.push(`${nom} : pile ${coque.getAttribute('data-pile')} mais « + » invisible, la garde n’a rien vérifié`)
    const aire = (a, c) => Math.max(0, Math.min(a.r, c.r) - Math.max(a.x, c.x)) * Math.max(0, Math.min(a.b, c.b) - Math.max(a.y, c.y))
    const autres = vues(pieces)
    for (const c of commandes) {
      for (const p of [...autres, ...commandes.filter((d) => d.el !== c.el && d.n > c.n)]) {
        if (p.el.contains(c.el) || c.el.contains(p.el)) continue
        const s = aire(c, p)
        if (s > 0) fautes.push(`${nom} : « ${c.n} » et « ${p.n} » se recouvrent sur ${Math.round(s)} px² (${Math.round(Math.min(c.r, p.r) - Math.max(c.x, p.x))} × ${Math.round(Math.min(c.b, p.b) - Math.max(c.y, p.y))}, pile ${coque.getAttribute('data-pile')})`)
      }
      if (c.y < 0 || c.b > window.innerHeight) fautes.push(`${nom} : « ${c.n} » sort de l’écran (y ${Math.round(c.y)} → ${Math.round(c.b)})`)
    }
    return fautes
  }, { pile: PILE_REJEU18, pieces: PIECES_REJEU18, nom })
}

async function jouerRejeu18(page, taille, ids) {
  const context = page.context()
  await carteRefusee(context)
  await simulationParRoute(context, { simulation: 'perimee' })
  const fautes = []
  for (const [cas, id] of [['simulation périmée', ids.toit], ['simulation périmée et bandeau du brouillon', ids.brouillon]]) {
    await ouvrirAtelier(page, id, taille)
    await expect(page.getByTestId('cal-resume-panneaux')).toHaveText(/^[1-9]\d*\s+panneau/, { timeout: 120_000 })
    for (const etape of ['toit', 'panneaux', 'electrique']) {
      await page.getByTestId(`cal-etape-${etape}`).click()
      await expect(page.getByTestId(`cal-etape-${etape}`)).toHaveAttribute('aria-current', 'step')
      let derniere = []
      try {
        await expect.poll(async () => { derniere = await mesurerPileRejeu18(page, `${taille.cle}, ${cas}, ${etape}`); return derniere },
          { timeout: 30_000, intervals: [250, 500, 1000] }).toEqual([])
      } catch { /* la dernière lecture porte les fautes */ }
      fautes.push(...derniere)
    }
  }
  return fautes
}

for (const taille of [{ cle: '390x664', largeur: 390, hauteur: 664 }, { cle: '820x1180', largeur: 820, hauteur: 1180 }]) {
  test(`Rejeu 18: pile de zoom, boussole et « + » / « − » à ${taille.largeur} × ${taille.hauteur}, simulation périmée — 0 px² avec les pièces, la consigne et le tiroir (Chromium puis WebKit)`, async ({ page, playwright, browserName }, testInfo) => {
    test.skip(browserName !== 'chromium', 'le cas lance WebKit lui-même après Chromium')
    test.setTimeout(1_800_000)
    await amorcerSession(page)
    const ids = {
      toit: await calepinageParApi(page.request, 'Rejeu18 Toit', { layout: true, cadre: true }),
      brouillon: await calepinageParApi(page.request, 'Rejeu18 Brouillon', { layout: true, cadre: true }),
    }
    await brouillonDunAutrePoste(page.request, ids.brouillon)
    const fautes = (await jouerRejeu18(page, taille, ids)).map((f) => `Chromium ${f}`)
    let webkit = null
    try { webkit = await playwright.webkit.launch() } catch { webkit = null }
    if (!webkit) testInfo.annotations.push({ type: 'webkit', description: 'navigateur WebKit non installé : seul Chromium a été mesuré' })
    else {
      const telephone = taille.largeur < 640
      const contexte = await webkit.newContext({
        viewport: { width: taille.largeur, height: taille.hauteur }, deviceScaleFactor: 2, isMobile: telephone, hasTouch: true,
        baseURL: testInfo.project.use.baseURL, storageState: testInfo.project.use.storageState,
      })
      try {
        const pageWebkit = await contexte.newPage()
        await amorcerSession(pageWebkit)
        fautes.push(...(await jouerRejeu18(pageWebkit, taille, ids)).map((f) => `WebKit ${f}`))
      } finally { await contexte.close(); await webkit.close() }
    }
    expect(fautes, 'commandes de la pile de zoom ou boussole qui recouvrent une pièce, la consigne ou le tiroir').toEqual([])
  })
}

// ACAL2139 — à 820 × 1180 le bandeau du projet doit se lire. Le nom (`cal-projet-titre`) tient ENTIER (aucun texte coupé : pas de
// débordement, boîte dans l'en-tête et dans la fenêtre) et porte son texte entier en `title` ; le sous-titre peut s'abréger (« … »)
// mais alors son texte entier reste lu en `title`. Mesure DOM des boîtes, jamais un pixel. Le bandeau fixe du tri quotidien des
// problèmes (donnée de la base de démonstration) n'est pas mesuré : il ne dépend pas du bandeau du projet.
test('ACAL2139 : à 820 × 1180 le nom du calepinage se lit entier', async ({ page }) => {
  test.setTimeout(600_000)
  await carteRefusee(page.context())
  await amorcerSession(page)
  const id = await calepinageParApi(page.request, 'ACAL2139 Villa familiale', { layout: true, cadre: true })
  await ouvrirAtelier(page, id, { cle: '820x1180', largeur: 820, hauteur: 1180 })
  await expect(page.getByTestId('cal-projet-titre')).toBeVisible()
  const lu = await page.evaluate(() => {
    const boite = (el) => {
      const r = el.getBoundingClientRect()
      return { haut: r.top, bas: r.bottom, gauche: r.left, droite: r.right }
    }
    const titre = document.querySelector('[data-testid="cal-projet-titre"]')
    const sous = document.querySelector('[data-testid="cal-projet-sous-titre"]')
    const entete = titre.closest('header') || titre.closest('h1').parentElement
    const mesure = (el) => ({
      texte: (el.textContent || '').trim(), title: el.getAttribute('title'),
      scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight,
      boite: boite(el),
    })
    return {
      titre: mesure(titre), sous: sous ? mesure(sous) : null, entete: boite(entete),
      fenetre: { largeur: window.innerWidth, hauteur: window.innerHeight },
    }
  })
  const t = lu.titre
  expect(t.texte, 'le nom du calepinage est écrit').not.toBe('')
  expect(t.scrollWidth, 'nom : aucun débordement horizontal (texte coupé)').toBeLessThanOrEqual(t.clientWidth)
  expect(t.scrollHeight, 'nom : aucun débordement vertical (texte coupé)').toBeLessThanOrEqual(t.clientHeight)
  expect(t.boite.gauche, 'nom : dans la fenêtre à gauche').toBeGreaterThanOrEqual(0)
  expect(t.boite.droite, 'nom : dans la fenêtre à droite').toBeLessThanOrEqual(lu.fenetre.largeur)
  expect(t.boite.haut, 'nom : dans l’en-tête (haut)').toBeGreaterThanOrEqual(lu.entete.haut - 1)
  expect(t.boite.bas, 'nom : dans l’en-tête (bas)').toBeLessThanOrEqual(lu.entete.bas + 1)
  expect(t.title, 'nom : le texte entier est en title').toBe(t.texte)
  if (lu.sous) {
    const entier = lu.sous.scrollWidth <= lu.sous.clientWidth
    expect(entier || lu.sous.title === lu.sous.texte, 'sous-titre : entier, ou abrégé avec son texte entier en title').toBe(true)
  }
})

// ACAL1819 — liste des calepinages au téléphone (390 × 664) : titre + « + » 44 × 44 sur une ligne, pastilles d'état derrière
// « Filtres », le nom de la première carte dans le premier écran. Mesure DOM des boîtes, jamais un pixel. Écrit pour la CI.
test('ACAL1819: liste à 390 × 664 — le nom de la première carte est dans le premier écran', async ({ page }) => {
  test.setTimeout(300_000)
  await amorcerSession(page)
  await calepinageParApi(page.request, 'ACAL1819 Liste')
  await page.setViewportSize({ width: 390, height: 664 })
  await page.goto('/calepinage')
  const nom = page.locator('.cliste-carte .cliste-nom').first()
  await expect(nom).toBeVisible({ timeout: 120_000 })
  const boite = await nom.boundingBox()
  expect(boite.y + boite.height, 'bas du nom de la première carte sur 664').toBeLessThanOrEqual(664)
  const plus = await page.getByRole('button', { name: /Nouveau calepinage/ }).boundingBox()
  expect(plus.width, '« + » : largeur').toBeGreaterThanOrEqual(44)
  expect(plus.width, '« + » : pas pleine largeur').toBeLessThan(80)
  const titre = await page.locator('.cliste-titre').boundingBox()
  expect(Math.abs((plus.y + plus.height / 2) - (titre.y + titre.height / 2)), '« + » et titre sur la même ligne').toBeLessThan(24)
  await expect(page.getByTestId('cal-liste-filtres-etat')).toBeHidden()
  await page.getByTestId('acal957-filtres-basculer').click()
  await expect(page.getByTestId('cal-liste-filtres-etat')).toBeVisible()
})

// Rejeu 19 (ACAL1825) — la maquette v2 de la liste n'a PAS de barre latérale d'ERP : ses cartes (435 × 334 à 1440 × 900) sont
// mesurées sur une zone de 1 344 px. La cote équivalente de l'écran réel est CALCULÉE : même nombre de colonnes, même gouttière,
// zone de la maquette réduite de la largeur de la barre lue sur l'écran (`.sidebar`, 240 px), jamais la constante 435.
test('Rejeu 19: liste des calepinages — carte à la mesure équivalente de la maquette v2 avec la barre ERP de 240 px (1440 × 900)', async ({ page, browser }) => {
  test.setTimeout(300_000)
  const grille = () => {
    const cartes = [...document.querySelectorAll('.cliste-carte, [data-carte-maquette]')]
    const boite = (e) => e.getBoundingClientRect()
    const rangee = cartes.filter((c) => Math.abs(boite(c).y - boite(cartes[0]).y) < 2)
    const g = getComputedStyle(cartes[0].parentElement)
    return {
      colonnes: rangee.length, gouttiere: parseFloat(g.columnGap), zone: boite(cartes[0].parentElement).width,
      largeur: boite(cartes[0]).width, hauteur: boite(cartes[0]).height, rayon: getComputedStyle(cartes[0]).borderTopLeftRadius,
      barre: document.querySelector('.sidebar')?.getBoundingClientRect().width ?? 0,
    }
  }
  const maquette = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
  await maquette.goto(pathToFileURL(join(here, '../../docs/audits/l5-calepinage/maquettes-v2/Liste.dc.html')).href)
  await maquette.evaluate(() => document.querySelectorAll('main a[href="#"][style*="border-radius: 20px"]')
    .forEach((a) => a.setAttribute('data-carte-maquette', '')))
  const m = await maquette.evaluate(grille)
  expect(m.colonnes, 'maquette : trois colonnes').toBe(3)
  await amorcerSession(page)
  for (let i = 0; i < 3; i += 1) await calepinageParApi(page.request, `Rejeu 19 Liste ${i}`)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/calepinage')
  await expect(page.locator('.cliste-carte').nth(2)).toBeVisible({ timeout: 120_000 })
  const r = await page.evaluate(grille)
  expect(r.barre, 'la barre latérale de l’ERP est là (240 px)').toBeGreaterThan(200)
  const equivalente = (m.zone - r.barre - (m.colonnes - 1) * m.gouttiere) / m.colonnes
  test.info().annotations.push({ type: 'mesure', description: `réel ${r.largeur.toFixed(1)} × ${r.hauteur.toFixed(1)} ; équivalente ${equivalente.toFixed(1)} ; maquette ${m.largeur.toFixed(1)} × ${m.hauteur}` })
  expect(r.colonnes, 'même nombre de colonnes que la maquette').toBe(m.colonnes)
  expect(r.gouttiere, 'même gouttière que la maquette').toBe(m.gouttiere)
  expect(r.rayon, 'même rayon que la maquette').toBe(m.rayon)
  expect(Math.abs(r.largeur - equivalente), `largeur de carte ${r.largeur} contre l’équivalente ${equivalente}`).toBeLessThanOrEqual(4)
  expect(r.hauteur, 'une carte n’est pas plus haute que celle de la maquette').toBeLessThanOrEqual(m.hauteur + 4)
})

// Rejeu 20 — la barre des étapes (le rail du bas) reste ENTIÈRE dans la fenêtre à 390 × 664 et 390 × 844, tiroir OUVERT, avec et sans le
// bandeau « Site non localisé » ou celui du brouillon : bas du rail ≤ innerHeight, le rail ne recouvre ni le tiroir ni ses boutons.
// La lecture porte aussi les boîtes qui expliquent un écart (barre du projet, bandeaux, corps, scène, tiroir, défilement de la coque).
async function mesurerRailRejeu20(page, nom) {
  return page.evaluate((nom) => {
    const boite = (css) => { const r = document.querySelector(css)?.getBoundingClientRect(); return r ? [Math.round(r.top), Math.round(r.bottom)] : null }
    const rail = document.querySelector('[data-testid="cal-rail-etapes"]')?.getBoundingClientRect()
    const tiroir = document.querySelector('.cal-panneau-etape[data-tiroir="1"]')
    const coque = document.querySelector('.cal-coque')
    if (!rail || !tiroir) return [`${nom} : rail ou tiroir introuvable`]
    const fautes = []
    const diagnostic = `fenêtre ${window.innerHeight}, rail ${Math.round(rail.top)}-${Math.round(rail.bottom)}, tiroir ${JSON.stringify(boite('.cal-panneau-etape[data-tiroir="1"]'))}, `
      + `barre ${JSON.stringify(boite('.cal-barre-projet'))}, bandeaux ${JSON.stringify(boite('.cal-coque-alertes'))}, corps ${JSON.stringify(boite('.cal-coque-corps'))}, `
      + `scène ${JSON.stringify(boite('#rp9-studio-scene'))}, coque défilée de ${coque?.scrollTop} (${coque?.scrollHeight}/${coque?.clientHeight}), libre ${coque?.getAttribute('data-pl-libre')}`
    if (tiroir.getAttribute('data-deplie') !== '1') fautes.push(`${nom} : le tiroir n’est pas ouvert`)
    if (rail.bottom > window.innerHeight + 0.5) fautes.push(`${nom} : la barre des étapes sort de la fenêtre (bas ${Math.round(rail.bottom)} > ${window.innerHeight}) — ${diagnostic}`)
    if (rail.top < 0) fautes.push(`${nom} : la barre des étapes sort par le haut (${Math.round(rail.top)}) — ${diagnostic}`)
    const t = tiroir.getBoundingClientRect()
    const recouvre = (r) => Math.min(r.bottom, rail.bottom) - Math.max(r.top, rail.top) > 0.5 && Math.min(r.right, rail.right) - Math.max(r.left, rail.left) > 0.5
    if (recouvre(t)) fautes.push(`${nom} : la barre des étapes recouvre le tiroir (tiroir bas ${Math.round(t.bottom)}, rail haut ${Math.round(rail.top)}) — ${diagnostic}`)
    // La boîte VISIBLE d'un bouton : sa boîte rognée par chaque ancêtre qui défile ou coupe (`overflow` ≠ visible). Le corps du tiroir
    // défile : un bouton plus bas que sa fenêtre y est seulement rangé dans le défilement, il n'est pas à l'écran, donc la barre ne le
    // recouvre pas (Chromium, `elementFromPoint` y rend la barre : le point est hors du tiroir). Le tiroir lui-même est testé plus haut.
    const visible = (el) => {
      const r = el.getBoundingClientRect()
      const v = { top: r.top, bottom: r.bottom, left: r.left, right: r.right }
      for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
        const o = getComputedStyle(a)
        if (o.overflowX === 'visible' && o.overflowY === 'visible') continue
        const c = a.getBoundingClientRect()
        v.top = Math.max(v.top, c.top); v.bottom = Math.min(v.bottom, c.bottom); v.left = Math.max(v.left, c.left); v.right = Math.min(v.right, c.right)
      }
      return v.bottom > v.top && v.right > v.left ? v : null
    }
    for (const b of tiroir.querySelectorAll('button, a[href], input, select, textarea, summary')) {
      if (b.closest('[hidden]')) continue
      const r = b.getBoundingClientRect()
      const v = visible(b)
      if (r.width > 0 && r.height > 0 && getComputedStyle(b).visibility !== 'hidden' && v && recouvre(v)) fautes.push(`${nom} : la barre des étapes recouvre « ${(b.getAttribute('aria-label') || b.textContent || b.id || b.tagName).trim().slice(0, 40)} » du tiroir`)
    }
    return fautes
  }, nom)
}

async function jouerRejeu20(page, taille, ids) {
  const fautes = []
  for (const [cas, id] of [['sans bandeau', ids.libre], ['bandeau « Site non localisé »', ids.sansSite], ['bandeau du brouillon', ids.brouillon]]) {
    await ouvrirAtelier(page, id, taille)
    if (cas.includes('Site non localisé')) await expect(page.getByText(/Site non localisé|Position approximative/i).first(), 'le bandeau « Site non localisé » est posé').toBeVisible({ timeout: 60_000 })
    if (cas.includes('brouillon')) await expect(page.getByTestId('cal-brouillon-bandeau'), 'le bandeau du brouillon est posé').toBeVisible({ timeout: 60_000 })
    const poignee = page.locator('.cal-panneau-etape[data-tiroir="1"] .cal-tiroir-poignee')
    if ((await poignee.getAttribute('aria-expanded')) !== 'true') await poignee.click()
    await expect(page.locator('.cal-panneau-etape[data-tiroir="1"]')).toHaveAttribute('data-deplie', '1')
    let derniere = []
    try {
      await expect.poll(async () => { derniere = await mesurerRailRejeu20(page, `${taille.cle}, ${cas}`); return derniere },
        { timeout: 30_000, intervals: [250, 500, 1000] }).toEqual([])
    } catch { /* la dernière lecture porte les fautes */ }
    fautes.push(...derniere)
  }
  return fautes
}

for (const taille of [{ cle: '390x664', largeur: 390, hauteur: 664 }, { cle: '390x844', largeur: 390, hauteur: 844 }]) {
  test(`Rejeu 20: barre des étapes dans la fenêtre à ${taille.largeur} × ${taille.hauteur}, tiroir ouvert, bandeau « Site non localisé » ou du brouillon`, async ({ page }) => {
    test.setTimeout(1_800_000)
    await amorcerSession(page)
    const ids = {
      libre: await calepinageParApi(page.request, 'Rejeu20 Libre', { layout: true, cadre: true }),
      sansSite: await calepinageParApi(page.request, 'Rejeu20 Sans site', { layout: true, sansSite: true }),
      brouillon: await calepinageParApi(page.request, 'Rejeu20 Brouillon', { layout: true, cadre: true }),
    }
    await brouillonDunAutrePoste(page.request, ids.brouillon)
    await carteRefusee(page.context())
    const fautes = await jouerRejeu20(page, taille, ids)
    expect(fautes, 'barre des étapes hors de la fenêtre ou posée sur le tiroir ouvert').toEqual([])
  })
}
// Rejeu 20 (ACAL1825) — la pastille « N points à régler » (24 px de haut dans la maquette v2) tenait sur DEUX lignes (30 px de texte)
// dans la carte de 354 px : le texte débordait de la pastille. Elle ne se coupe plus (une ligne) et grandit avec son texte au besoin.
// Un calepinage neuf n'a aucun point servi : la pastille de la carte est alors posée avec le même balisage et la même classe
// (`.cliste-signal`) que `CalepinageList.jsx`, pour mesurer la FEUILLE DE STYLE sur la vraie carte.
test('Rejeu 20: pastille « N points à régler » — le texte tient dans sa pastille (1440 × 900)', async ({ page }) => {
  test.setTimeout(300_000)
  await amorcerSession(page)
  await calepinageParApi(page.request, 'Rejeu 20 Pastille')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/calepinage')
  await expect(page.locator('.cliste-carte').first()).toBeVisible({ timeout: 120_000 })
  const m = await page.evaluate(() => {
    const pied = document.querySelector('.cliste-carte .cliste-pied')
    let pastille = pied.querySelector('.cliste-signal[data-ton="regler"]')
    if (!pastille) {
      pastille = document.createElement('span')
      pastille.className = 'cliste-signal'
      pastille.dataset.ton = 'regler'
      pastille.textContent = '6 points à régler'
      pied.insertBefore(pastille, pied.children[1] || null)
    }
    const r = pastille.getBoundingClientRect()
    const interne = document.createRange()
    interne.selectNodeContents(pastille)
    const t = interne.getBoundingClientRect()
    const cs = getComputedStyle(pastille)
    return { l: r.left, t: r.top, r: r.right, b: r.bottom, h: r.height, tl: t.left, tt: t.top, tr: t.right, tb: t.bottom, th: t.height, ligne: parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2, barre: document.querySelector('.sidebar')?.getBoundingClientRect().width ?? 0 }
  })
  test.info().annotations.push({ type: 'mesure', description: `pastille ${(m.r - m.l).toFixed(1)} × ${m.h.toFixed(1)} ; texte ${(m.tr - m.tl).toFixed(1)} × ${m.th.toFixed(1)}` })
  expect(m.barre, 'la barre latérale de l’ERP est là (240 px)').toBeGreaterThan(200)
  expect(m.th, 'le texte tient sur une ligne').toBeLessThan(m.ligne * 1.6)
  // Le rectangle d'un Range sur du texte est la ZONE DE CONTENU DE LA POLICE (ascendante + descendante de la police première de la
  // pile), pas la ligne posée : avec « Noto Sans Arabic » en tête de pile (police système de l'image CI) elle vaut 25 px à 12 px de
  // corps, soit 1 px de plus que la pastille (24 px), alors que les lettres dessinées sont loin du bord (mesuré sous Chromium,
  // feuilles réelles : texte 406-431 pour une pastille 407-431). La boîte comparable à la pastille est la LIGNE du texte
  // (`line-height`, 18 px), centrée sur ce même rectangle : on la compare, jamais la zone de contenu de la police.
  const centre = (m.tt + m.tb) / 2
  const ligneHaut = centre - m.ligne / 2
  const ligneBas = centre + m.ligne / 2
  for (const [nom, dedans] of [['haut', ligneHaut >= m.t - 0.5], ['bas', ligneBas <= m.b + 0.5], ['gauche', m.tl >= m.l - 0.5], ['droite', m.tr <= m.r + 0.5]]) {
    expect(dedans, `le texte ne déborde pas de la pastille par le ${nom}`).toBe(true)
  }
})
})

// Rejeu 20 (ACAL1958) — le bouton « Préparer les documents » valait 340 × 52 sans phrase de durée voisine et 330 × 104 avec elle
// (dossiers à durée omise : `.cal-res-pied-ligne` non vide). Un seul gabarit. La pile ne sert pas ici de résultat à durée omise :
// l'état « avec phrase » est posé en écrivant un motif dans la carte voisine VRAIE du pied (`.cal-res-pied-ligne`, vide avant simulation).
test('Rejeu 20: « Préparer les documents » 340 × 52 dans tous les états de résultat', async ({ page }) => {
  test.setTimeout(600_000)
  await carteRefusee(page.context())
  await amorcerSession(page)
  const id = await calepinageParApi(page.request, 'Rejeu 20 Pied', { layout: true })
  await ouvrirAtelier(page, id, { largeur: 1440, hauteur: 900 })
  await page.getByTestId('cal-etape-resultats').click()
  const pied = page.getByTestId('cal-resultats-pied')
  await expect(pied).toBeVisible({ timeout: 60_000 })
  const bouton = pied.getByRole('button', { name: /Préparer les documents/ })
  const taille = async () => { const b = await bouton.boundingBox(); return [Math.round(b.width), Math.round(b.height)] }
  expect(await taille(), 'sans phrase de durée (avant simulation / incomplet)').toEqual([340, 52])
  await pied.evaluate((el) => {
    el.querySelector('.cal-res-pied-ligne').textContent = 'La durée de vie n’est pas calculée : la fiche du module ne porte pas sa dégradation annuelle.'
  })
  expect(await taille(), 'avec la phrase de durée voisine (dossiers à durée omise)').toEqual([340, 52])
  await expect(pied.locator('.cal-res-pied-ligne')).toBeVisible()
})

test.describe('plafond de la maquette (sans pile, hors série)', () => {
// ACAL1286/ACAL1293 — la base committée elle-même tient sous la maquette v2 (sans pile : lit le JSON). Rouge tant que la base
// relevée sur l'ancienne coque dit 34 / 36 contrôles ; l'orchestrateur la relève (`CAL_MESURES_ECRIRE=1`) sur la pile.
test('ACAL1286+ACAL1293: la base de mesures tient sous la maquette v2 (≤ 35 contrôles, ≤ 7 tailles de texte)', () => {
  const base = lireBase()
  expect(base.controles_visibles, 'base : contrôles visibles à l’arrivée').toBeLessThanOrEqual(PLAFOND_MAQUETTE.controles)
  expect(base.mode_guide?.controles_premier_ecran, 'base : contrôles du premier écran guidé').toBeLessThanOrEqual(PLAFOND_MAQUETTE.controles)
  expect(base.tailles_texte_distinctes, 'base : tailles de texte').toBeLessThanOrEqual(PLAFOND_MAQUETTE.tailles_texte)
})

// ACAL1286 / D-ACAL-291 — la base est la limite et ne peut que baisser. Sans pile : lit le JSON committé.
test('ACAL1286+D-ACAL-291: la base committée ne dépasse pas la limite ratifiée par le fondateur', () => {
  expect(ecartsLimiteRatifiee(lireBase())).toEqual([])
})

test('ACAL1286+D-ACAL-291: au-dessus de la base la spec échoue, en dessous elle passe et dit que la base peut baisser', () => {
  const base = { panneaux: { onglets: 0, controles_panneau: 15 }, electrique: { onglets: 0, controles_panneau: 18 } }
  // plus haut : refusé, l'étape et la grandeur nommées
  expect(ecartsParEtape({ panneaux: { onglets: 0, controles_panneau: 16 }, electrique: { onglets: 0, controles_panneau: 18 } }, base))
    .toEqual(['étape « panneaux » : controles_panneau 16 dépasse la base 15'])
  // égal : passe, rien à baisser
  const egal = { panneaux: { onglets: 0, controles_panneau: 15 }, electrique: { onglets: 0, controles_panneau: 18 } }
  expect(ecartsParEtape(egal, base)).toEqual([])
  expect(baissesPossibles(egal, base)).toEqual([])
  // plus bas : passe, et la base peut baisser
  const bas = { panneaux: { onglets: 0, controles_panneau: 12 }, electrique: { onglets: 0, controles_panneau: 18 } }
  expect(ecartsParEtape(bas, base)).toEqual([])
  expect(baissesPossibles(bas, base)).toEqual(['panneaux / controles_panneau : 12 sous la base 15, la base peut baisser (CAL_MESURES_ECRIRE=1)'])
  // la base elle-même ne remonte pas au-dessus de la limite ratifiée (Panneaux 16 = hausse non ratifiée)
  const relevee = lireBase()
  const remontee = { ...relevee, mode_guide: { ...relevee.mode_guide, par_etape: { ...relevee.mode_guide.par_etape, panneaux: { onglets: 0, controles_panneau: 16 } } } }
  expect(ecartsLimiteRatifiee(remontee)).toEqual(['étape « panneaux » controles_panneau : 16 dépasse la limite ratifiée 15 (D-ACAL-291 : la base ne remonte pas sans l’accord du fondateur)'])
  expect(ecartsLimiteRatifiee({ ...relevee, tailles_texte_distinctes: 8 })).toHaveLength(1)
})

// Le plafond figé est celui de la maquette v2 du dépôt, recompté par la même règle (aucune pile, aucune écriture).
test('ACAL1293: PLAFOND_MAQUETTE = contrôles de maquettes-v2/Main.dc.html à 1440 × 900', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(pathToFileURL(MAQUETTE_V2).href)
  await page.waitForLoadState('load')
  const mesure = await mesurerPremierEcran(page)
  test.info().annotations.push({ type: 'maquette_v2', description: `${mesure} contrôles` })
  expect(mesure, 'contrôles de la maquette v2').toBe(PLAFOND_MAQUETTE.controles)
})
})

// ACAL1293 — la COMPARAISON des noms (sans pile) : un champ de la v2 porte son étiquette (« Longueur » enveloppe le champ, dont la
// valeur « 12,4 » n'est pas un nom), un contrôle RENOMMÉ a son pendant nommé dans RENOMMES_V2, et un pendant absent de la v2 reste une faute.
test('ACAL1293: la v2 nomme ses champs par leur étiquette, un contrôle renommé a son pendant, un pendant absent reste une faute', async ({ page }) => {
  await page.setContent('<a href="#" aria-label="Retour aux calepinages">x</a>'
    + '<label>Longueur <span><input value="12,4" inputmode="decimal"><span>m</span></span></label>'
    + '<label>Largeur <span><input value="8,6" inputmode="decimal"><span>m</span></span></label>'
    + '<input aria-label="Hauteur" value="3"><button type="button" aria-label="Tracer un pan">t</button><ol><li data-sonner-toast><button aria-label="Close toast">×</button></li></ol>') // R3 : la fermeture d’un toast n’est pas un contrôle de l’atelier
  const pendants = new Set(await lirePremierEcran(page))
  expect([...pendants]).toEqual(['retour aux calepinages', 'longueur', 'largeur', 'hauteur', 'tracer un pan'])
  const reels = ['calepinages', 'ajouter un pan', 'longueur', 'largeur', 'montrer au client']
  expect(controlesSansPendant(reels, pendants)).toEqual([])
  // Le pendant doit EXISTER dans la v2 : sans « Tracer un pan », « Ajouter un pan » redevient une faute ; un nom inconnu aussi.
  pendants.delete('tracer un pan')
  expect(controlesSansPendant([...reels, 'poser un obstacle'], pendants)).toEqual(['ajouter un pan', 'poser un obstacle'])
})

// ACAL1293 — l'étape Toit guidée n'a aucun contrôle visible sans pendant dans la v2, hors SANS_PENDANT_V2 (clé + tâche).
// Compte sans bandeau d'alerte (`.cal-coque-alertes`). CRÉE un calepinage : à jouer sur la pile, pas hors série.
test('ACAL1293: chaque contrôle visible de l’étape Toit guidée a son pendant dans la maquette v2', async ({ page, browser }) => {
  test.setTimeout(600_000) // deux démarrages de l'atelier + l'enregistrement du toit de la maquette
  await carteRefusee(page.context())
  await amorcerSession(page)
  const id = await calepinageParApi(page.request, 'ACAL1293')
  await ouvrirAtelier(page, id, { largeur: 1440, hauteur: 900 })
  await attendreAtelierPret(page)
  // Le même état que la maquette : toit de 12,4 × 8,6 m créé, enregistré, puis l'atelier rouvert.
  await poserToitDeLaMaquette(page)
  await ouvrirAtelier(page, id, { largeur: 1440, hauteur: 900 })
  await attendreAtelierPret(page)
  await attendreToitFerme(page) // le toit enregistré est rechargé avant toute lecture
  await page.getByTestId('cal-etape-toit').click()
  await expect(page.getByTestId('cal-etape-toit')).toHaveAttribute('aria-current', 'step')
  await page.waitForLoadState('networkidle')
  const reels = await lirePremierEcran(page, { sansAlertes: true })
  console.log(`ACAL1293 contrôles de l’étape Toit (${reels.length}) : ${JSON.stringify(reels)}`)

  const maquette = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await maquette.goto(pathToFileURL(MAQUETTE_V2).href)
  const pendants = new Set(await lirePremierEcran(maquette))
  await maquette.close()

  const sansPendant = controlesSansPendant(reels, pendants)
  expect(sansPendant, 'contrôles de l’étape Toit sans pendant dans la v2 (hors liste nommée)').toEqual([])
  expect(reels.length, 'contrôles sans bandeau d’alerte').toBeLessThanOrEqual(PLAFOND_MAQUETTE.controles)
})
