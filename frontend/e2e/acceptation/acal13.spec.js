// Preuves en direct ACAL, lane « cloud8-C » (résultats, liste, paramètres, pompage).
//   ACAL2153 citations du profil de départ en français (écran des paramètres)
//   ACAL2158 phrases de l'étude de pompage et du rapport d'étude
//   ACAL2171 « N points électriques restent à régler » sous le chiffre (bureau et 390 × 844)
//   ACAL2173 liste : 50 lignes en moins de 5 s, aucune lecture ne met un calcul en file (bureau et 390 × 844)
//   ACAL2170 « Mois par mois » entier à 1440 × 900, sur un calepinage réellement simulé
// La série PVGIS de la pile est bouchonnée : aucun CHIFFRE de production n'est jugé, seulement phrases et états.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { API_DJANGO, assurerSessionPage, lireJson, textePdf, uniq } from '../helpers.js'
import { groupe } from './_oracles.js'
import { RACINE } from './_enregistrement.js'
import { py, fermerDjangoApresTout } from './_django.js'
import { stable } from './_etats.js'

const etape = groupe('ACAL', ['ACAL2153', 'ACAL2158', 'ACAL2171', 'ACAL2173', 'ACAL2170'])
fermerDjangoApresTout()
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

// ── Données (préfixe cloud8-C) ───────────────────────────────────────────────
async function calepinageAvec(tag, layout) {
  const m = uniq('c8c')
  return py(`import json
from decimal import Decimal as D
from apps.crm.models import Lead
from apps.calepinage.models import Calepinage
from apps.ventes.domain.geometrie import layout_hash
co = ${SOC}
lead = Lead.objects.create(company=co, nom='cloud8-C ${tag} ${m}', ville='Casablanca', type_installation='residentiel', facture_hiver=D('3000'))
lay = json.loads(${J(J(layout))})
c = Calepinage.objects.create(company=co, lead_id=lead.pk, titre='cloud8-C ${tag} ${m}', roof_layout=lay, layout_hash=layout_hash(lay))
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

const resultatServi = async (request, id) => lireJson(await request.get(`${CAL}/calepinages/${id}/resultat/`, T), 'resultat')
const parcoursServi = async (request, id) => lireJson(await request.get(`${CAL}/calepinages/${id}/parcours/`, T), 'parcours')
const pointsElectriques = (parcours) => (parcours?.manque ?? [])
  .filter((m) => m?.etape === 'electrique' && m.gravite === 'a_regler')
  .reduce((s, m) => s + Number(m.nombre ?? 1), 0)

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

async function ouvrirResultats(page, id) {
  await page.goto(`/calepinage/${id}`)
  await expect.poll(() => page.evaluate(() => Boolean(window.__taqinorRoofBooted)), T).toBe(true)
  await expect(page.getByTestId('cal-rail-etapes')).toBeVisible(T)
  await expect(page.locator('#rp9-status')).not.toHaveText(/^Chargement/, T)
  await page.getByTestId('cal-etape-resultats').click()
  await expect(page.getByTestId('cal-etape-resultats')).toHaveAttribute('aria-current', 'step', T)
}

// ════════════════════════════════════════════════════════════════════════════
// ACAL2153 — les citations affichées des réglages du profil de départ sont en français.
// ════════════════════════════════════════════════════════════════════════════
// Titres de pages publiées (noms propres d'une page, pas des phrases) retirés avant de chercher de l'anglais.
const TITRES_DE_PAGES = [
  'Array and system losses', 'Array incidence loss (IAM)', 'Module quality losses', 'Array mismatch losses',
  'Array thermal losses', 'U-value (thermal losses)', 'LID loss', 'Albedo usual coefficients', 'Bifacial systems',
  'Polystring connection', 'Configuration check', 'Hourly radiation', 'P50/P90 evaluations', 'TMY Weather File Primer',
  'Module performance degradation', 'Ageing', 'Auxiliaries consumption', 'System Losses', 'Soiling loss',
  'Unavailability loss', 'Ohmic losses', 'Inverter sizing and stringing recommendations',
]
const ANGLAIS = /\b(the|and|of|is|are|with|which|that|this|from|should|when|measurements|indicates?|recommended|values?|default|between|than|must|loss|losses|system)\b/i
const sansTitres = (t) => TITRES_DE_PAGES.reduce((s, titre) => s.split(titre).join(' '), t)
  .replace(/https?:\/\/\S+/g, ' ')

etape('L73.2153', ['ACAL2153'], async ({ page }) => {
  // Lecture seule : aucun réglage société n'est modifié.
  const releves = []
  await page.setViewportSize({ width: 1280, height: 2000 })
  await page.goto('/calepinage/reglages/demarrage-rapide')
  await expect(page.getByTestId('acal405-demarrage')).toBeVisible(T)
  await expect(page.getByTestId('acal405-echec-lecture')).toHaveCount(0)
  const sansSource = page.getByTestId('acal405-sans-source')
  await expect(sansSource).toBeVisible(T)
  await sansSource.locator('summary').click()
  const items = sansSource.locator('li')
  await expect(items.first()).toBeVisible()
  for (const t of await items.allInnerTexts()) releves.push(['démarrage rapide · sans valeur publiée', t])
  for (const t of await page.locator('[data-testid^="acal405-citation-"]').allTextContents()) releves.push(['démarrage rapide · citation complète', t])
  const nbSansSource = await items.count()
  const nbCitations = releves.length - nbSansSource
  await sansSource.scrollIntoViewIfNeeded()
  await capture(page, 'ACAL2153-demarrage-rapide')

  await page.goto('/calepinage/reglages')
  await expect(page.getByTestId('calx69-ecran')).toBeVisible(T)
  await expect(page.locator('[data-testid^="calx69-aide-"]').first()).toBeVisible(T)
  for (const t of await page.locator('[data-testid^="calx69-aide-"]').allInnerTexts()) releves.push(['réglages · aide', t])
  const saisies = await page.locator('[data-testid^="calx69-reference-"] input, [data-testid^="calx69-reference-"] textarea')
    .evaluateAll((els) => els.map((e) => e.value).filter(Boolean))
  for (const t of saisies) releves.push(['réglages · référence', t])
  await page.locator('[data-testid^="calx69-aide-"]').first().scrollIntoViewIfNeeded()
  await capture(page, 'ACAL2153-reglages')

  ecrire('ACAL2153-citations.txt', releves.map(([o, t]) => `[${o}] ${t}`).join('\n') + '\n')
  const anglais = releves.filter(([, t]) => ANGLAIS.test(sansTitres(t)))
  console.log(`[ACAL2153] ${releves.length} textes lus (${nbSansSource} sans valeur, ${nbCitations} citations complètes, ${releves.length - nbSansSource - nbCitations} sur l'écran des réglages) ; ${anglais.length} avec de l'anglais`)
  console.log(`[ACAL2153] titres de pages anglais rencontrés : ${J(TITRES_DE_PAGES.filter((titre) => releves.some(([, t]) => t.includes(titre))))}`)
  expect(releves.length, 'des citations sont affichées').toBeGreaterThan(0)
  expect(anglais, 'aucune phrase anglaise dans un motif ou une citation affichés').toEqual([])
})

// ── Réglages société (PARTAGÉS) : lus d'abord, jamais écrasés ────────────────
/** Réglages PARTAGÉS : seuls les VIDES sont remplis (profil de départ, puis mode météo et fenêtre, sans valeur
 *  publiée). Les deux clés météo posées par cette lane sont retirées en fin de fichier. */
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
            sim[cle] = {'valeur': val, 'source': 'societe', 'reference': 'cloud8-C'}
            poses.append(cle)
    p.simulation = sim
    p.save(update_fields=['simulation'])
sortie({'avant': avant, 'apres': essai() if avant else None, 'poses': poses})`)
  if (r.avant) console.log(`[cloud8-C] simulation refusée d'abord (${r.avant}) ; réglages VIDES remplis (profil de départ${r.poses.length ? ` + ${r.poses.join(', ')}` : ''})`)
  return r
}

async function retirerMeteoPosee() {
  await py(`from apps.calepinage.models import ParametresCalepinage
for p in ParametresCalepinage.objects.filter(company=${SOC}):
    sim = dict(p.simulation or {})
    for cle in ('mode_meteo', 'fenetre_annees'):
        if (sim.get(cle) or {}).get('reference') == 'cloud8-C':
            del sim[cle]
    p.simulation = sim
    p.save(update_fields=['simulation'])
sortie(1)`)
}

/** Calepinage complet : toit sud, matériel réel, simulation du service. */
async function calepinageSimule(tag, count = 8) {
  const cal = await calepinageAvec(tag, docSud(count))
  await designerMateriel(cal.id)
  const r = await semerSiVide(cal.id)
  if (r.avant && r.apres) throw new Error(`simulation REFUSÉE même après le semis des vides : ${r.apres}`)
  if (!r.avant) console.log(`[cloud8-C] calepinage ${cal.id} simulé avec les réglages en place`)
  return cal
}

// ════════════════════════════════════════════════════════════════════════════
// ACAL2171 — simulation complète + points électriques à régler : une phrase et un bouton sous le chiffre.
// ════════════════════════════════════════════════════════════════════════════
async function parcours2171(page, request, variante) {
  const cal = await calepinageSimule(`2171-${variante}`)
  await ouvrirResultats(page, cal.id)
  const zone = page.locator('[data-zone="etape-resultats"]')
  const heros = zone.locator('[data-tuile="heros"] .cal-res-tuile-valeur')
  return { cal, zone, heros }
}

const phrase2171 = (n) => (n > 1
  ? `${n} points électriques restent à régler : le résultat peut changer.`
  : '1 point électrique reste à régler : le résultat peut changer.')

async function jouer2171(page, suivi, context, variante) {
  await carteRefusee(context, suivi)
  const { cal, heros } = await parcours2171(page, page.request, variante)
  try {
    const parcours = await parcoursServi(page.request, cal.id)
    const n = pointsElectriques(parcours)
    const resultat = await resultatServi(page.request, cal.id)
    console.log(`[ACAL2171 ${variante}] points électriques servis = ${n} ; lignes électriques : ${J((parcours.manque ?? []).filter((m) => m.etape === 'electrique'))} ; résultat : ${J(Object.keys(resultat))}`)
    expect(n, 'le cas exige au moins un point électrique à régler').toBeGreaterThan(0)
    await expect(heros).toBeVisible(T)
    const chiffre = (await heros.innerText()).trim()
    expect(chiffre).toMatch(/\d/)
    const bloc = page.getByTestId('cal-res-points-electriques')
    await expect(bloc).toBeVisible(T)
    await expect(bloc).toContainText(phrase2171(n))
    await expect(heros, 'le chiffre reste affiché').toBeVisible()
    const [bh, bb] = [await heros.boundingBox(), await bloc.boundingBox()]
    expect(bb.y, 'la phrase est SOUS le chiffre').toBeGreaterThanOrEqual(bh.y + bh.height - 1)
    await bloc.scrollIntoViewIfNeeded()
    await capture(page, `ACAL2171-${variante}`)
    const bouton = page.getByTestId('cal-res-points-electriques-aller')
    await expect(bouton).toHaveText('Aller à l’étape Électrique')
    const largeur = page.viewportSize().width
    const boite = await bouton.boundingBox()
    expect(boite.x).toBeGreaterThanOrEqual(0)
    expect(boite.x + boite.width).toBeLessThanOrEqual(largeur + 1)
    await bouton.click()
    // L'étape Électrique s'ouvre sur son premier onglet (`parcoursGuide.js`, ouverture : « verdict-electrique »).
    await expect(page).toHaveURL(/onglet=verdict-electrique/, T)
    await expect(page.getByTestId('cal-etape-electrique')).toHaveAttribute('aria-current', 'step', T)
    await capture(page, `ACAL2171-${variante}-electrique`)
    // L'étape Électrique charge encore ses lectures : on attend le calme AVANT de supprimer le dossier, sinon ses
    // propres requêtes tombent en 404 sur un calepinage que la spec vient d'effacer (faux incident d'oracle).
    await page.waitForLoadState('networkidle', T).catch(() => undefined)
  } finally {
    // Nettoyage DIFFÉRÉ après la lecture des oracles : la page vivante relit son dossier (aperçu du devis, entrée
    // électrique) et un dossier effacé sous elle donnait de faux 404.
    aNettoyer2171.push(cal)
  }
}
const aNettoyer2171 = []
test.afterAll(async () => { for (const c of aNettoyer2171) await nettoyer(c).catch(() => undefined) })

etape('L73.2171-BUREAU', ['ACAL2171'], async ({ page, context, suivi }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await jouer2171(page, suivi, context, 'BUREAU')
})

etape('L73.2171-TEL', ['ACAL2171'], async ({ page, context, suivi }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await jouer2171(page, suivi, context, 'TEL')
})

// N = 0 : aucune phrase. Joué d'abord en vrai ; si la pile sert des points, le parcours est servi sans ses lignes
// électriques « à régler » (réponse réelle filtrée), et c'est dit dans la sortie.
etape('L73.2171-ZERO', ['ACAL2171'], async ({ page, context, suivi }) => {
  await carteRefusee(context, suivi)
  await context.route(/\/calepinage\/calepinages\/\d+\/parcours\/(\?.*)?$/, async (route) => {
    const reelle = await route.fetch()
    const corps = await reelle.json()
    corps.manque = (corps.manque ?? []).filter((m) => !(m.etape === 'electrique' && m.gravite === 'a_regler'))
    await route.fulfill({ response: reelle, json: corps })
  })
  const cal = await calepinageSimule('2171-ZERO')
  try {
    const n = pointsElectriques(await parcoursServi(page.request, cal.id))
    console.log(`[ACAL2171 ZERO] la pile sert ${n} point(s) ; l'écran reçoit le parcours réel privé de ses lignes électriques`)
    await ouvrirResultats(page, cal.id)
    await expect(page.locator('[data-zone="etape-resultats"] [data-tuile="heros"] .cal-res-tuile-valeur')).toBeVisible(T)
    await expect(page.getByTestId('cal-res-points-electriques')).toHaveCount(0)
    await expect(page.getByText(/points? électriques? restent? à régler/)).toHaveCount(0)
    await capture(page, 'ACAL2171-ZERO')
  } finally {
    await nettoyer(cal)
  }
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL2170 — « Mois par mois » entier à 1440 × 900, série servie par la VRAIE simulation de la pile.
// Même mesure que calepinage-mesures-hauteurs.spec.js « Lot 69 (a) » (non modifié).
// ════════════════════════════════════════════════════════════════════════════
etape('L73.2170', ['ACAL2170'], async ({ page, context, suivi }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await carteRefusee(context, suivi)
  const cal = await calepinageSimule('2170')
  try {
    const resultat = await resultatServi(page.request, cal.id)
    const serie = resultat?.production?.mensuel ?? resultat?.autoconsommation?.par_mois
    console.log(`[ACAL2170] série mensuelle servie : ${Array.isArray(serie) ? serie.length : J(serie)} mois`)
    expect(serie, 'une série mensuelle est servie').toBeTruthy()
    await ouvrirResultats(page, cal.id)
    const lancer = page.getByTestId('calx48-lancer-bouton')
    if (await lancer.isVisible().catch(() => false) && await lancer.isEnabled()) await lancer.click()
    await expect(page.getByTestId('cal-resultats-mois')).toBeVisible(T)
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    const mesure = await page.evaluate(() => {
      const boite = (sel) => {
        const el = document.querySelector(sel)
        if (!el) return null
        const r = el.getBoundingClientRect()
        return { haut: r.top, bas: r.bottom, hauteur: r.height }
      }
      return {
        mois: boite('[data-testid="cal-resultats-mois"]'),
        noms: boite('[data-testid="cal-resultats-mois"] .cal-res-mois-noms'),
        pied: boite('[data-testid="cal-resultats-pied"]'),
        ecran: window.innerHeight,
      }
    })
    console.log(`[ACAL2170] mesure ${J(mesure)}`)
    await capture(page, 'ACAL2170')
    expect(mesure.mois.hauteur).toBeGreaterThan(0)
    expect(mesure.noms, 'les noms de mois sont rendus').not.toBeNull()
    expect(mesure.noms.hauteur).toBeGreaterThan(0)
    expect(mesure.noms.bas, 'les noms de mois sont dans l’écran').toBeLessThanOrEqual(mesure.ecran)
    if (mesure.pied) expect(mesure.noms.bas, 'les noms de mois sont au-dessus du pied').toBeLessThanOrEqual(mesure.pied.haut + 1)
  } finally {
    // quitter l'écran avant de retirer le dossier : une page restée ouverte relit un calepinage supprimé (404)
    await page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => {})
    await page.goto('/calepinage').catch(() => {})
    await page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => {})
    await nettoyer(cal)
  }
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL2158 — phrases du pompage : virgule française, hypothèse par colonne, point au-dessus du souhaité.
// ════════════════════════════════════════════════════════════════════════════
const POINT_AU_DESSUS = 'à cette hauteur, elle débite davantage, c’est son point de fonctionnement'

/** Une pompe et un variateur cloud8-C avec courbe publiée et prix de vente. */
async function materielPompage() {
  const m = uniq('c8c')
  return py(`from decimal import Decimal as D
from apps.stock.models import Produit, Categorie
co = ${SOC}
ref = Produit.objects.filter(company=co, categorie__type_equipement='pompe').first()
def cat(type_eq):
    c = Categorie.objects.filter(company=co, type_equipement=type_eq).first()
    return c or Categorie.objects.create(company=co, nom='cloud8-C %s ${m}' % type_eq, type_equipement=type_eq)
pompe = Produit.objects.create(company=co, nom='cloud8-C pompe immergée ${m}', sku='C8C-P-${m}', categorie=cat('pompe'), pompe_kw=D('1.1'), tension_v=380,
    courbe_pompe={'debits_m3h': [0, 6, 12, 18, 24], 'hmt_m': [80, 72, 60, 42, 20]}, prix_vente=D('9000'))
var = Produit.objects.create(company=co, nom='cloud8-C variateur ${m}', sku='C8C-V-${m}', categorie=cat('variateur'), pompe_kw=D('1.5'), tension_v=380, prix_vente=D('5000'))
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
v = creer_variante(c, nom='cloud8-C V1', roof_layout=c.roof_layout, resultat=c.resultat)
retenir_variante(v, user=U.objects.get(username='demo_admin'))
sortie(1)`)
}

const POINT_DECIMAL = /\d\.\d/

etape('L73.2158', ['ACAL2158'], async ({ page, context, suivi }) => {
  await carteRefusee(context, suivi)
  const materiel = await materielPompage()
  const cal = await calepinageSimule('2158')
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
    ecrire('ACAL2158-ecran.txt', texteEcran + '\n')
    const sansNoms = (t) => [materiel.nom_pompe, materiel.nom_variateur].reduce((s, n) => s.split(n).join(' '), t)
    const phrasesAPoint = sansNoms(texteEcran).split('\n').filter((l) => POINT_DECIMAL.test(l))
    console.log(`[ACAL2158] lignes de l'écran avec un point décimal : ${J(phrasesAPoint)}`)
    console.log(`[ACAL2158] pompe retenue : ${await page.getByTestId('cal-pompage-pompe').innerText()}`)
    console.log(`[ACAL2158] alerte forage : ${await page.getByTestId('cal-pompage-alerte-plafond_forage').allInnerTexts()}`)
    console.log(`[ACAL2158] « point au-dessus » présent à l'écran : ${texteEcran.includes(POINT_AU_DESSUS)}`)
    await capture(page, 'ACAL2158-ecran', { fullPage: true })
    await hyp.scrollIntoViewIfNeeded()
    await capture(page, 'ACAL2158-ecran-table')
    await expect(page.getByTestId('cal-pompage-alerte-plafond_forage')).toContainText('12,5 m³/h')
    expect.soft(phrasesAPoint, 'virgule française à l’écran').toEqual([])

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
    ecrire('ACAL2158-rapport.txt', texte + '\n')
    const depart = texte.indexOf('Pompage')
    console.log(`[ACAL2158] extrait du rapport : ${texte.slice(Math.max(0, texte.indexOf('Débit souhaité') - 200), texte.indexOf('Débit souhaité') + 1800)} (début section ${depart})`)
    expect(texte).toContain('La pompe retenue est la plus petite pompe compatible')
    expect(texte).toContain(POINT_AU_DESSUS)
    expect(texte).toContain('45,5')
    expect(texte).toContain('10,5')
    expect(texte).not.toContain('45.5')
    expect(texte).not.toContain('10.5')
    await capture(page, 'ACAL2158-documents')
    // L'assertion « soft » de l'écran ne lève pas : sans cette ligne, l'enregistrement écrirait PASS sur un test rouge.
    expect(test.info().errors.map((e) => String(e.message).split('\n')[0]), 'virgule française à l’écran').toEqual([])
  } finally {
    await nettoyer(cal)
    await retirerProduits([materiel.pompe, materiel.variateur])
  }
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL2173 — 50 lignes simulées : page servie en moins de 5 s, aucune lecture ne met un calcul en file.
// ════════════════════════════════════════════════════════════════════════════
const JOURNAL_CELERY = '/tmp/claude-0/s/596478613946/scratchpad/celery.log'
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
        sim[k] = {'valeur': v, 'source': 'societe', 'reference': 'cloud8-C'}
    if vides:
        p.simulation = sim
        p.save(update_fields=['simulation'])
faits = []
debut = time.time()
for i in range(1, 50):
    lead = Lead.objects.create(company=co, nom='cloud8-C 2173-${tag}-%02d' % i, ville='Casablanca', type_installation='residentiel', facture_hiver=D('3000'))
    c = Calepinage.objects.create(company=co, lead_id=lead.pk, titre='cloud8-C 2173-${tag}-%02d' % i, roof_layout=m.roof_layout, layout_hash=m.layout_hash)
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
import json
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
c = Calepinage.objects.filter(company=${SOC}, titre__startswith='cloud8-C 2173-${tag}-').order_by('-pk').first()
import copy
d_origine = copy.deepcopy(c.resultat)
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
c.resultat = d_origine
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
  await expect(page.getByText(`cloud8-C 2173-${tag}-`, { exact: false }).first()).toBeVisible(T)
  console.log(`[ACAL2173 ${variante}] écran : compteur « ${await page.getByTestId('liste-compteur').innerText()} » en ${(Date.now() - debut) / 1000} s ; signaux visibles : ${J(await page.locator('[data-testid^="cal-signal-"]').allInnerTexts().then((t) => [...new Set(t)].slice(0, 8)))}`)
  await capture(page, `ACAL2173-${variante}`)
  await stable(async () => lireJournal(), { pas: 1500 })
  const apres = lireJournal()
  if (avant === null) console.log('[ACAL2173] journal celery absent')
  else {
    const neuf = apres.slice(avant.length)
    const recues = neuf.split('\n').filter((l) => /received|calepinage/i.test(l))
    console.log(`[ACAL2173 ${variante}] journal celery : ${avant.length} -> ${apres.length} octets ; lignes neuves « received » ou calepinage : ${J(recues.slice(0, 10))}`)
  }
}

etape('L73.2173-BUREAU', ['ACAL2173'], async ({ page, suivi }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await jouer2173(page, suivi, 'BUREAU')
})

etape('L73.2173-TEL', ['ACAL2173'], async ({ page, suivi }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await jouer2173(page, suivi, 'TEL')
})

test.afterAll(async () => {
  if (lot2173) await nettoyer(...lot2173.cals)
  await retirerMeteoPosee()
})
