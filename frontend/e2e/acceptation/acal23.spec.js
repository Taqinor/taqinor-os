// Preuves en direct ACAL, lane « cloud8-M » (parcours P81.*) : chaque clause « fini quand » de ACAL700, 935, 792,
// 813, 815, 1314 et 1280. La série PVGIS de la pile est bouchonnée : aucun CHIFFRE de production n'est jugé, seulement
// phrases, états et égalités entre écran et serveur. Jamais d'`expect.soft`, aucune attente à durée fixe : les clauses
// non tenues sont empilées dans `ecarts` et affirmées à la fin de l'étape (toutes les clauses sont jouées).
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { API_DJANGO, assurerSessionPage, lireJson, telephoneMobileUnique, uniq } from '../helpers.js'
import { groupe } from './_oracles.js'
import { RACINE } from './_enregistrement.js'
import { py, fermerDjangoApresTout } from './_django.js'

const etape = groupe('ACAL', ['ACAL700', 'ACAL935', 'ACAL792', 'ACAL813', 'ACAL815', 'ACAL1314', 'ACAL1280'])
const aNettoyer = { cals: [], produits: [] }
// Enregistré AVANT la fermeture du shell : le nettoyage a encore besoin de lui.
test.afterAll(async () => { await nettoyer() })
fermerDjangoApresTout()
test.describe.configure({ timeout: 900_000 })
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('taqinor:welcome:seen:v1', '1'))
  await assurerSessionPage(page)
})

const CAL = `${API_DJANGO}/calepinage`
const T = { timeout: 120_000 }
const J = JSON.stringify
const SOC = "U.objects.get(username='demo_admin').company"
const CAPTURES = join(RACINE, 'docs/audits/acceptation/ACAL/captures')
const capture = async (page, nom, options = {}) => {
  mkdirSync(CAPTURES, { recursive: true })
  await page.screenshot({ path: join(CAPTURES, `P81-${nom}.png`), ...options })
}
const noter = (titre, valeur) => console.log(`[P81 ${titre}] ${typeof valeur === 'string' ? valeur : J(valeur)}`)
const PIN = { lat: 33.5731, lng: -7.5898 }
const PAN_A = [[-7.5899, 33.5732], [-7.5897, 33.5732], [-7.5897, 33.5730], [-7.5899, 33.5730]]
const COURBE24 = Array.from({ length: 24 }, (_, h) => (h >= 8 && h < 20 ? 0.75 : 0.25))
const docSud = (count) => ({
  version: 2,
  pin: PIN,
  modules: [{ id: 'm1', pmaxWc: 710 }],
  zones: [{
    id: 'z1', label: 'PAN-SUD', vertices: PAN_A, pitchDeg: 15, facingAzimuthDeg: 180,
    geometry: {
      count, azimuthDeg: 180.0, tiltDeg: 15.0, family: 'south', flush: true, moduleId: 'm1',
      panels: Array.from({ length: count }, (_, i) => ({ cx: -6 + (i % 6) * 2.4, cy: -4 + Math.floor(i / 6) * 1.4, n: i + 1, rangee: 'A' })),
    },
  }],
  consumption: { methode: 'courbe', courbe24: COURBE24, source: { origine: 'saisie', saisi_le: '2026-11-21T08:00:00Z' } },
})

// ── Données (préfixe cloud8-M) ───────────────────────────────────────────────
async function calepinageAvec(tag, layout) {
  const m = uniq('c8m')
  const cal = await py(`import json
from decimal import Decimal as D
from apps.crm.models import Lead
from apps.calepinage.models import Calepinage
from apps.ventes.domain.geometrie import layout_hash
co = ${SOC}
lead = Lead.objects.create(company=co, nom='cloud8-M ${tag} ${m}', ville='Casablanca', type_installation='residentiel', facture_hiver=D('3000'))
lay = json.loads(${J(J(layout))})
c = Calepinage.objects.create(company=co, lead_id=lead.pk, titre='cloud8-M ${tag} ${m}', roof_layout=lay, layout_hash=layout_hash(lay))
sortie({'id': c.pk, 'lead': lead.pk})`)
  aNettoyer.cals.push(cal)
  return cal
}

async function nettoyer() {
  const liste = aNettoyer.cals.splice(0)
  const produits = aNettoyer.produits.splice(0)
  if (!liste.length && !produits.length) return
  const r = await py(`from apps.crm.models import Lead
from apps.calepinage.models import Calepinage
from apps.stock.models import Produit, FicheTechnique
restes = []
from apps.ventes.models import Devis
for d in Devis.objects.filter(lead_id__in=${J(liste.map((c) => Number(c.lead)))}):
    try:
        d.delete()
    except Exception as e:
        restes.append('devis %s : %s' % (d.pk, e))
for c in Calepinage.objects.filter(pk__in=${J(liste.map((c) => Number(c.id)))}):
    try:
        c.delete()
    except Exception as e:
        restes.append('calepinage %s : %s' % (c.pk, e))
for l in Lead.objects.filter(pk__in=${J(liste.map((c) => Number(c.lead)))}):
    try:
        l.delete()
    except Exception as e:
        restes.append('lead %s : %s' % (l.pk, e))
for p in Produit.objects.filter(pk__in=${J(produits.map(Number))}):
    try:
        FicheTechnique.objects.filter(produit_id=p.pk).delete()
        p.delete()
    except Exception as e:
        restes.append('produit %s : %s' % (p.pk, e))
sortie(restes)`)
  noter('nettoyage, restes', r)
}

/** Module + onduleur RÉELS du catalogue désignés (patron acal8/acal18). */
async function designerMateriel(id, { hybride = false, moduleId = null } = {}) {
  const r = await py(`from apps.calepinage.models import Calepinage
from apps.calepinage.services.chaines import CHAMPS_MODULE, CHAMPS_ONDULEUR
from apps.calepinage.services.electrique import enregistrer_entree
from apps.stock.selectors import produits_par_type_fiche_qs, plage_batterie_onduleur
from apps.stock.selectors_fiche_technique import produits_modules_qs, specs_for_produit
from apps.ventes.domain.geometrie import layout_hash
c = Calepinage.objects.get(pk=${Number(id)})
def premier(qs, champs, garder=lambda p: not p.nom.lower().startswith('cloud')):
    for p in sorted(qs, key=lambda x: x.pk):
        if not garder(p):
            continue
        s = specs_for_produit(p) or {}
        if all(s.get(cle) not in (None, '') for cle, _ in champs):
            return {'id': p.pk, 'nom': p.nom}
    return None
impose = ${Number(moduleId) || 0}
module = premier(produits_modules_qs(c.company), CHAMPS_MODULE,
                 *([lambda p: p.pk == impose] if impose else []))
def convient(p):
    if p.nom.lower().startswith('cloud'):
        return False
    return ${hybride ? 'bool(plage_batterie_onduleur(p)) and plage_batterie_onduleur(p) != (0.0, 0.0)' : 'True'}
onduleur = premier(produits_par_type_fiche_qs(c.company, 'onduleur'), CHAMPS_ONDULEUR, convient)
if module and onduleur:
    corps = {'module_produit': module['id']}
    corps['onduleur_produit'] = onduleur['id']
    enregistrer_entree(c, corps, user=U.objects.get(username='demo_admin'))
    c.refresh_from_db()
    lay = c.roof_layout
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

/** Simulation par le service ; les seuls réglages société VIDES sont remplis (et laissés, BRIEF2). */
async function simuler(id) {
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
            sim[cle] = {'valeur': val, 'source': 'societe', 'reference': 'cloud8-M'}
            poses.append(cle)
    p.simulation = sim
    p.save(update_fields=['simulation'])
sortie({'avant': avant, 'apres': essai() if avant else None, 'poses': poses})`)
  if (r.avant) noter('simulation', r)
  if (r.avant && r.apres) throw new Error(`simulation REFUSÉE : ${r.apres}`)
}

async function calepinageSimule(tag, materiel = {}, layout = docSud(8)) {
  const cal = await calepinageAvec(tag, layout)
  await designerMateriel(cal.id, materiel)
  await simuler(cal.id)
  return cal
}

/** Carte refusée (réseau sortant fermé) : fond de repli, comme acal18. */
async function carteRefusee(context, suivi) {
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    const reelle = await route.fetch()
    const corps = await reelle.json()
    corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-c8m', mapboxToken: null }
    await route.fulfill({ response: reelle, json: corps })
  })
  suivi.attendre(/api\.maptiler\.com/, 403)
  await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({
    status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}',
  }))
}

async function ouvrir(page, id, requete) {
  // Une modification non enregistrée lève « beforeunload » : on quitte la page quand même.
  page.removeAllListeners('dialog')
  page.on('dialog', (d) => d.accept())
  await page.goto(`/calepinage/${id}?${requete}`)
  await expect(page.getByTestId('cal-onglet-panneau')).toBeVisible(T)
}
/** Au téléphone le panneau de l'étape est un tiroir replié : on le déplie. */
async function deplier(page) {
  const poignee = page.getByRole('button', { name: 'Agrandir ou réduire le panneau du bas' })
  await expect(poignee).toBeVisible(T)
  if ((await poignee.getAttribute('aria-expanded')) !== 'true') await poignee.click()
}
const BUREAU = { width: 1440, height: 900 }
const TELEPHONE = { width: 390, height: 844 }

const tenir = (ecarts) => (ok, message) => { if (!ok) ecarts.push(message) }
const lire = (chemin) => readFileSync(join(RACINE, chemin), 'utf8')
const plat = (s) => String(s).replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim()
const resultatDe = async (page, id) => lireJson(await page.request.get(`${CAL}/calepinages/${id}/resultat/`, T), 'resultat')
const DEPASSEMENT = () => document.documentElement.scrollWidth - document.documentElement.clientWidth

/** « Générer le devis » par le bouton de l'atelier (étape Toit) ; rend la carte « devis créé ». */
async function genererDevis(page, id) {
  await ouvrir(page, id, 'onglet=toit')
  await page.getByRole('button', { name: 'Générer le devis' }).first().click()
  const carte = page.getByTestId('cal-devis-cree')
  const confirmer = page.getByRole('button', { name: 'Confirmer et générer' })
  await expect(carte.or(confirmer).first()).toBeVisible({ timeout: 300_000 })
  if (await confirmer.isVisible()) await confirmer.click()
  await expect(carte).toBeVisible({ timeout: 300_000 })
  return carte
}

// ════════════════════════════════════════════════════════════════════════════
// ACAL700 — « la borne haute rend l'écran de la maquette, le résultat complet ne le rend pas ».
//  c1 héros « Production la première année · au plus » ............................ affirmée
//  c2 « C'est un plafond : <n> … Le chiffre réel sera plus bas. » ................. affirmée (rédaction du produit,
//     L62A-G2-05 « N perte(s) manquante(s) » : écart de rédaction avec la fiche, journalisé)
//  c3 « <etapes_comptees> étapes sur <etapes_a_compter> » ......................... affirmée
//  c4 liste numérotée « Pour un résultat complet » : libellé clair + raison ...... affirmée
//  c5 « Renseigner » >= 44 px et ouvre le champ visé ............................. affirmée
//  c6 bloc « Démarrage rapide » (bouton vers les réglages) ....................... affirmée
//  c7 « Ce qui est déjà sûr » : panneaux, kWc, Raccordement, Ombres proches ...... affirmée contre le serveur
//  c8 note « années basses / indice » : dite par les deux blocs absents (maquette v2) ... affirmée
//  c9 résultat complet : aucun de ces blocs ...................................... affirmée
//  c10 niveau essentiel (aucun mode expert) ...................................... affirmée
//  c11 « après saisie et nouveau calcul l'écran complet apparaît » ............... affirmée
//  NON JOUABLE : « société neuve : liste les trois réglages » et « Renseigner » d'un réglage société — les réglages
//  sont ceux de la société de démonstration, partagés, qu'on ne retire pas ; aucune seconde société autorisée.
// ════════════════════════════════════════════════════════════════════════════
etape('P81.resultat-incomplet', ['ACAL700'], async ({ page, context, suivi }) => {
  const ecarts = []
  const ok = tenir(ecarts)
  await page.setViewportSize(BUREAU)
  await carteRefusee(context, suivi)
  const moduleSansGamma = await py(`from apps.stock.models import Produit, FicheTechnique
from apps.stock.selectors_fiche_technique import produits_modules_qs
co = ${SOC}
p = next(p for p in sorted(produits_modules_qs(co), key=lambda x: x.pk) if not p.nom.lower().startswith('cloud'))
fiches = list(FicheTechnique.objects.filter(produit_id=p.pk))
p.pk = None
p.id = None
p._state.adding = True
p.nom = 'cloud8-M panneau sans gamma ${uniq('x')}'
if getattr(p, 'sku', None):
    p.sku = 'c8m-${uniq('g')}'
p.save()
for f in fiches:
    f.pk = None
    f.id = None
    f._state.adding = True
    f.produit = p
    f.temp_coeff_pmax_pct_c = None
    f.save()
sortie(p.pk)`)
  aNettoyer.produits.push(moduleSansGamma)
  const cal = await calepinageSimule('700', { moduleId: moduleSansGamma })
  const servi = await resultatDe(page, cal.id)
  const total = servi.production.total
  const a = servi.cascade?.a_renseigner
  const parcours = await lireJson(await page.request.get(`${CAL}/calepinages/${cal.id}/parcours/`, T), 'parcours')
  noter('700 servi', { total, a_renseigner: a, pose: servi.pose, etapes: parcours.etapes?.map((e) => [e.cle, e.etat]) })
  expect(total.complete).not.toBe(true)

  await ouvrir(page, cal.id, 'onglet=production')
  const carte = page.getByTestId('acal700-incomplet')
  await expect(carte).toBeVisible(T)
  ok(!page.url().includes('mode=expert'), 'c10 : la carte exige le mode expert')
  const etiquette = plat(await page.getByTestId('acal700-etiquette').innerText())
  ok(/^production la première année · au plus$/i.test(etiquette), `c1 : étiquette « ${etiquette} »`)
  const n = total.socle_manquant?.length
  const phrase = plat(await page.getByTestId('acal700-plafond').innerText())
  ok(phrase === `C'est un plafond : ${n} ${n > 1 ? 'pertes manquantes' : 'perte manquante'}. Le chiffre réel sera plus bas.`, `c2 : « ${phrase} » (socle ${n})`)
  noter('700 c2 nombre de la fiche', { fiche: Math.max(a.etapes_a_compter - a.etapes_comptees, a.lignes.length), ecran: n })
  const progres = plat(await page.getByTestId('acal700-progression').innerText())
  ok(progres.includes(`${a.etapes_comptees} ${a.etapes_comptees > 1 ? 'étapes' : 'étape'} sur ${a.etapes_a_compter}`), `c3 : « ${progres} »`)
  await expect(page.getByTestId('acal700-liste')).toContainText('Pour un résultat complet')
  const lignes = page.getByTestId('acal700-ligne')
  const textes = (await lignes.allInnerTexts()).map(plat)
  noter('700 c4 lignes', textes)
  ok(textes.length > 0, 'c4 : liste vide')
  // Les lignes « Facultatives » (hors socle) n'ont pas de rang, par dessin : seules les comptées sont numérotées.
  const rangs = (await lignes.locator('.cal-resinc-rang').allInnerTexts()).map(plat)
  noter('700 c4 rangs', rangs)
  ok(J(rangs.filter(Boolean)) === J(rangs.filter(Boolean).map((_, i) => String(i + 1))) && rangs.filter(Boolean).length === total.socle_manquant.length,
    `c4 : rangs ${J(rangs)}`)
  textes.forEach((t) => {
    ok(/Aucune valeur pour votre société|Absent de la fiche du panneau|Aucun onduleur désigné/.test(t), `c4 : sans raison claire « ${t} »`)
    ok(!/reglage_societe|fiche_panneau|[a-z]+_[a-z_]+/.test(t), `c4 : clé brute « ${t} »`)
  })
  await expect(page.getByTestId('acal700-demarrage')).toContainText('Démarrage rapide')
  const lienReglages = await page.getByTestId('acal700-lien-reglages').getAttribute('href')
  ok(/^\/calepinage\/reglages/.test(lienReglages), `c6 : lien ${lienReglages}`)
  const sur = page.getByTestId('acal700-sur')
  const tuiles = (await sur.locator('.cal-resinc-tuile').allInnerTexts()).map(plat)
  noter('700 c7 tuiles sûres', tuiles)
  const tuile = (nom) => tuiles.find((t) => t.toLowerCase().startsWith(nom.toLowerCase())) ?? ''
  const nombre = (t) => Number((t.match(/[\d][\d\s,]*/)?.[0] ?? 'x').replace(/\s/g, '').replace(',', '.'))
  ok(nombre(tuile('Panneaux')) === servi.pose.total_modules, `c7 : « ${tuile('Panneaux')} » ≠ ${servi.pose.total_modules}`)
  ok(Math.abs(nombre(tuile('Puissance')) - (servi.pose.kwc ?? total.kwc)) < 0.006, `c7 : « ${tuile('Puissance')} » ≠ ${servi.pose.kwc}`)
  const elecFait = parcours.etapes.find((e) => e.cle === 'electrique')?.etat === 'fait'
  ok(/Conforme/i.test(tuile('Raccordement')) === elecFait, `c7 : « ${tuile('Raccordement')} » alors que l'étape électrique fait=${elecFait}`)
  const ombres = servi.cascade?.postes_lisibles?.postes?.find((p) => p.poste === 'ombres_proches' && p.statut === 'compte')
  ok(ombres ? /%/.test(tuile('Ombres proches')) : /à (renseigner|compter)/i.test(tuile('Ombres proches')),
    `c7 : « ${tuile('Ombres proches')} » alors que le poste compté=${J(ombres)}`)
  await expect(page.getByTestId('acal1833-absent-indice')).toContainText("S'affiche dès que le résultat est complet.")
  await expect(page.getByTestId('acal1833-absent-annees')).toContainText("S'affiche dès que le résultat est complet.")
  const hauteurs = async () => Promise.all((await page.getByTestId('acal700-renseigner').all())
    .map(async (b) => Math.round((await b.boundingBox()).height)))
  const bureau = await hauteurs()
  await capture(page, 'ACAL700-bureau', { fullPage: true })
  await page.setViewportSize(TELEPHONE)
  await expect(carte).toBeVisible()
  const tel = await hauteurs()
  ok(Math.min(...bureau, ...tel) >= 44, `c5 : hauteurs Renseigner ${J(bureau)} / ${J(tel)}`)
  await carte.screenshot({ path: join(CAPTURES, 'P81-ACAL700-telephone.png') })
  await page.setViewportSize(BUREAU)

  await page.getByTestId('acal700-renseigner').first().click()
  await page.waitForURL(/\/stock/)
  const gamma = page.locator('#pf-ft-tcpmax')
  await expect(gamma).toBeVisible(T)
  await page.waitForLoadState('networkidle')
  const foyer = await page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName)
  ok(foyer === 'pf-ft-tcpmax', `c5 : « Renseigner » donne le focus à « ${foyer} », pas au coefficient γ Pmax (pf-ft-tcpmax)`)
  await capture(page, 'ACAL700-renseigner')
  await gamma.fill('-0.29')
  await page.getByRole('dialog').getByRole('button', { name: 'Mettre à jour' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0, T)
  await simuler(cal.id)
  const apres = await resultatDe(page, cal.id)
  expect(apres.production.total.complete).toBe(true)
  await ouvrir(page, cal.id, 'onglet=production')
  await expect(page.getByTestId('cal-onglet-panneau').getByText('Mois par mois')).toBeVisible(T)
  for (const id of ['acal700-incomplet', 'acal700-sur', 'acal700-liste', 'acal700-demarrage', 'acal1833-absent-indice', 'acal1833-absent-annees']) {
    await expect(page.getByTestId(id), `c9 : ${id}`).toHaveCount(0)
  }
  const devisAnnonce = plat(await page.getByTestId('cal-onglet-panneau').innerText()).match(/futur devis annoncerait[^.]*/i)?.[0] ?? null
  noter('700 après saisie', { p50: apres.production.total.p50_kwh, devisAnnonce })
  await capture(page, 'ACAL700-complet')
  expect(ecarts).toEqual([])
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL935 — « calepinage SANS matériel : la même phrase “À compléter : N points” au cadre du devis et au résumé
// d'affectation, jamais “indéterminé” ni “conforme” ».
//  c1 cadre après « Générer le devis » dit « À compléter : N points » .............. affirmée
//  c2 résumé d'affectation dit la même phrase ..................................... affirmée
//  c3 ni « indéterminé » ni « conforme » (cadre, carte, affectation) ............. affirmée
//  c4 téléphone 390 × 844 ......................................................... affirmée
// ════════════════════════════════════════════════════════════════════════════
etape('P81.a-completer-sans-materiel', ['ACAL935'], async ({ page, context, suivi }) => {
  await page.setViewportSize(BUREAU)
  await carteRefusee(context, suivi)
  const doc = docSud(8)
  delete doc.modules
  delete doc.zones[0].geometry.moduleId
  const cal = await calepinageAvec('935s', doc)
  await ouvrir(page, cal.id, 'onglet=toit')
  await page.getByRole('button', { name: 'Générer le devis' }).first().click()
  const carte = page.getByTestId('cal-devis-cree')
  const confirmer = page.getByRole('button', { name: 'Confirmer et générer' })
  const refus = page.getByText(/le devis attend son chiffre|ne peut pas être (généré|simulée)/i).first()
  await expect(carte.or(confirmer).or(refus).first()).toBeVisible({ timeout: 300_000 })
  if (await confirmer.isVisible()) {
    await confirmer.click()
    await expect(carte.or(refus).first()).toBeVisible({ timeout: 300_000 })
  }
  const creee = await carte.count() > 0
  const cible = creee ? carte : refus
  await cible.scrollIntoViewIfNeeded()
  noter('935 sans matériel', { devisCree: creee, texte: plat(await cible.locator('xpath=..').innerText()).slice(0, 700) })
  await capture(page, 'ACAL935-sans-materiel')
  expect(plat(await page.locator('body').innerText())).not.toMatch(/indéterminé/i)
  expect(creee, 'sans matériel, « Générer le devis » rend le cadre du devis').toBe(true)
  await expect(carte).toContainText(/À compléter : \d+ points?/)
})

etape('P81.a-completer', ['ACAL935'], async ({ page, context, suivi }) => {
  const ecarts = []
  const ok = tenir(ecarts)
  await page.setViewportSize(BUREAU)
  await carteRefusee(context, suivi)
  const cal = await calepinageAvec('935', docSud(8))
  await designerMateriel(cal.id)
  const lectures = []
  page.on('response', async (r) => {
    if (!/\/evaluer-electrique\/$/.test(r.url())) return
    let corps = null
    try { corps = await r.json() } catch { /* corps illisible */ }
    lectures.push({ statut: r.status(), corps_envoye: r.request().postData(), etat: corps?.etat, publication: corps?.publication, refus: r.status() >= 400 ? corps : undefined })
  })
  // ACAL2091 — la question « confirmer ce nombre de panneaux ? » est un 409 attendu, auquel on répond.
  suivi.attendre(new RegExp(`/calepinages/${cal.id}/generer-devis/`), 409)
  const carteDevis = await genererDevis(page, cal.id)
  const cadre = carteDevis.locator('[data-testid="cal-devis-etat"], [data-testid="cal-devis-indetermine"]').first()
  await expect(cadre).toBeVisible(T)
  await carteDevis.scrollIntoViewIfNeeded()
  noter('935 carte devis', plat(await carteDevis.innerText()))
  await capture(page, 'ACAL935-devis')
  const phraseCadre = plat(await cadre.innerText())
  const compte = phraseCadre.match(/À compléter : \d+ points?( \([^)]*\))?/)?.[0]
  ok(Boolean(compte), `c1 : cadre « ${phraseCadre.slice(0, 120)} »`)
  ok(!/indéterminé|\bconforme\b/i.test(plat(await carteDevis.innerText())), 'c3 : « indéterminé » ou « conforme » sur la carte devis')

  const resume = page.getByTestId('cal234-verdict-etat')
  const resumer = async (variante) => {
    await ouvrir(page, cal.id, 'mode=expert&onglet=affectation')
    if (variante === 'telephone') await deplier(page)
    const panneau = page.getByTestId('cal-onglet-panneau')
    const module = panneau.getByRole('button', { name: '1', exact: true }).first()
    await expect(module).toBeVisible(T)
    await module.click()
    for (let i = 2; i <= 8; i += 1) await panneau.getByRole('button', { name: String(i), exact: true }).first().click({ modifiers: ['Shift'] })
    await expect(page.getByTestId('cal234-selection')).toContainText('8 module(s)')
    await page.getByTestId('cal234-champ-chaine').fill('1')
    await page.getByTestId('cal234-champ-mppt').fill('1')
    await page.getByTestId('cal234-champ-onduleur').fill('1')
    await page.getByTestId('cal234-affecter').click()
    await expect(resume).toBeVisible(T)
    await expect(resume).not.toContainText('en cours', T)
    await resume.scrollIntoViewIfNeeded()
    const t = plat(await resume.innerText())
    noter(`935 résumé ${variante}`, t)
    noter(`935 lectures ${variante}`, lectures.splice(0))
    await capture(page, `ACAL935-affectation-${variante}`)
    ok(Boolean(compte) && t.includes(compte), `c2/c4 ${variante} : résumé « ${t} » ≠ cadre « ${compte} »`)
    ok(!/indéterminé|\bconforme\b/i.test(plat(await panneau.innerText())), `c3 ${variante} : « indéterminé » ou « conforme » à l'affectation`)
  }
  await resumer('bureau')
  await page.setViewportSize(TELEPHONE)
  await resumer('telephone')
  expect(ecarts).toEqual([])
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL792 — « “charger de 10 h à 14 h jusqu'à 80 %” s'enregistre ; un recouvrement est refusé sous la fenêtre fautive ».
//  c1 corps envoyé et persisté exact ; rouvert ⇒ mêmes valeurs ................... affirmée
//  c2 recouvrement refusé sous la fenêtre fautive ................................ affirmée
//  c3 trois fenêtres au plus PAR SORTE .......................................... affirmée
//  c4 relancer, lire l'état de charge visé (série horaire de l'écran) ............ affirmée
//  c5 part effaçable et plafond kW : saisis, enregistrés, relus ; jamais de défaut ; champ non touché non envoyé ... affirmée
//  c6 texte >= 12 px et cibles >= 44 px, bureau et téléphone ..................... affirmée
// ════════════════════════════════════════════════════════════════════════════
etape('P81.fenetres-batterie', ['ACAL792'], async ({ page, context, suivi }) => {
  const ecarts = []
  const ok = tenir(ecarts)
  await page.setViewportSize(BUREAU)
  await carteRefusee(context, suivi)
  const cal = await calepinageSimule('792', { hybride: true })
  const persiste = () => py(`from apps.calepinage.models import Calepinage
from apps.calepinage.services.electrique import entree_stockee
sortie(entree_stockee(Calepinage.objects.get(pk=${Number(cal.id)})).get('batterie'))`)
  const forme = page.getByTestId('acal167-declaration')
  const enregistrer = async () => {
    const [requete] = await Promise.all([
      page.waitForRequest((r) => r.method() === 'POST' && /\/entree-electrique\/$/.test(r.url())),
      page.getByTestId('acal167-enregistrer').click(),
    ])
    const reponse = await requete.response()
    return { corps: requete.postDataJSON(), statut: reponse.status() }
  }
  const saisir = async (sorte, rang, debut, fin, soc) => {
    await page.getByTestId(`acal792-ajouter-${sorte}`).click()
    await page.locator(`#acal792-${sorte}-${rang}-debut`).fill(String(debut))
    await page.locator(`#acal792-${sorte}-${rang}-fin`).fill(String(fin))
    if (soc !== undefined) await page.locator(`#acal792-${sorte}-${rang}-soc`).fill(String(soc))
  }
  await ouvrir(page, cal.id, 'mode=expert&onglet=batterie')
  await expect(forme).toBeVisible(T)
  const choix = await forme.locator('#acal167-produit option').evaluateAll((os) => os.find((o) => o.value && /Dyness 5 kWh/.test(o.textContent))?.value)
  expect(choix, 'batterie Dyness 5 kWh au catalogue').toBeTruthy()
  await forme.locator('#acal167-produit').selectOption(choix)
  await forme.locator('#acal167-strategie').selectOption('decalage')
  await saisir('charge', 0, 10, 14, 80)
  await saisir('decharge', 0, 18, 22)
  const envoi = await enregistrer()
  noter('792 corps', envoi.corps)
  const attendu = {
    charge: [{ heures: [10, 11, 12, 13], soc_cible_pct: 80 }],
    decharge: [{ heures: [18, 19, 20, 21], soc_cible_pct: null }],
  }
  expect(envoi.corps.batterie.fenetres).toEqual(attendu)
  ok(!('part_effacable_pct' in envoi.corps.batterie) && !('plafond_effacable_kw' in envoi.corps.batterie), 'c5 : champ de pointe jamais touché envoyé')
  await expect(page.getByTestId('acal167-message')).toBeVisible(T)
  expect((await persiste()).fenetres).toEqual(attendu)
  await page.reload()
  for (const [cle, v] of [['charge-0-debut', '10'], ['charge-0-fin', '14'], ['charge-0-soc', '80'], ['decharge-0-debut', '18'], ['decharge-0-fin', '22']]) {
    await expect(page.locator(`#acal792-${cle}`)).toHaveValue(v, T)
  }
  await page.getByTestId('acal792-fenetres').scrollIntoViewIfNeeded()
  await capture(page, 'ACAL792-rouvert')

  // c4 — relancer et lire l'état de charge sur la série horaire que l'écran « semaine type » demande.
  const socMax = async (nom) => {
    await simuler(cal.id)
    const [reponse] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('batterie_soc_pct'), T),
      ouvrir(page, cal.id, 'mode=expert&onglet=batterie'),
    ])
    expect(reponse.status()).toBe(200)
    const lignes = (await reponse.text()).replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => l.split(';'))
    const tete = lignes.findIndex((l) => l[0] === 'annee')
    expect(tete, 'en-tête annee du CSV').toBeGreaterThanOrEqual(0)
    const col = lignes[tete].indexOf('batterie_soc_pct')
    const valeurs = lignes.slice(tete + 1).map((l) => l[col]).filter((v) => v !== undefined && v !== '').map((v) => Number(v.replace(',', '.')))
    const max = valeurs.reduce((m, v) => Math.max(m, v), 0)
    noter(`792 SoC ${nom}`, { heures: valeurs.length, max, entete: lignes.slice(0, tete + 1).join(' | ') })
    await expect(page.getByTestId('acal447-semaine')).toBeVisible(T)
    await page.getByTestId('acal447-semaine').scrollIntoViewIfNeeded()
    await capture(page, `ACAL792-semaine-${nom}`)
    return max
  }
  const maxVise = await socMax('soc80')
  ok(maxVise > 0 && maxVise <= 80.05, `c4 : SoC maximal ${maxVise} % avec une cible de 80 %`)
  await page.locator('#acal792-charge-0-soc').fill('')
  await enregistrer()
  await expect(page.getByTestId('acal167-message')).toBeVisible(T)
  const maxLibre = await socMax('sans-cible')
  ok(maxLibre > maxVise, `c4 : sans cible le SoC maximal (${maxLibre} %) ne dépasse pas celui à 80 % (${maxVise} %) — plafond non démontré`)
  await page.locator('#acal792-charge-0-soc').fill('80')
  await enregistrer()
  await ouvrir(page, cal.id, 'mode=expert&onglet=batterie')
  await expect(page.locator('#acal792-charge-0-soc')).toHaveValue('80', T)
  await page.waitForLoadState('networkidle')

  // c2 — recouvrement : refus attendu (409), dit sous la fenêtre fautive.
  suivi.attendre(/\/entree-electrique\//, 409)
  await saisir('charge', 1, 12, 15)
  ok((await enregistrer()).statut === 409, 'c2 : recouvrement accepté')
  const erreur = page.getByTestId('acal792-charge-1-erreur')
  await expect(erreur).toContainText('Cette fenêtre recouvre une fenêtre de charge précédente', T)
  await expect(page.getByTestId('acal792-charge-0-erreur')).toHaveCount(0)
  await erreur.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await capture(page, 'ACAL792-recouvrement')
  expect((await persiste()).fenetres.charge).toHaveLength(1)

  // c3 — trois au plus, pour chaque sorte (décharge : une existe).
  await page.locator('#acal792-charge-1-debut').fill('15')
  await page.locator('#acal792-charge-1-fin').fill('16')
  await page.getByTestId('acal792-ajouter-charge').click()
  await expect(page.getByTestId('acal792-ajouter-charge')).toBeDisabled()
  await page.getByTestId('acal792-ajouter-decharge').click()
  await page.getByTestId('acal792-ajouter-decharge').click()
  await expect(page.getByTestId('acal792-ajouter-decharge')).toBeDisabled()

  const mesurer = () => page.getByTestId('acal792-fenetres').evaluate((el) => ({
    petits: [...el.querySelectorAll('p,label,button,input,span,legend')]
      .filter((e) => e.getBoundingClientRect().height && parseFloat(getComputedStyle(e).fontSize) < 12)
      .map((e) => (e.textContent || e.tagName).trim().slice(0, 40)),
    cibles: [...el.querySelectorAll('button,input,select')]
      .map((e) => [e.id || e.dataset.testid, Math.round(e.getBoundingClientRect().height)])
      .filter(([, h]) => h && h < 44),
  }))
  const bureau = await mesurer()
  await page.setViewportSize(TELEPHONE)
  await ouvrir(page, cal.id, 'mode=expert&onglet=batterie')
  await deplier(page)
  await expect(page.locator('#acal792-charge-0-soc')).toHaveValue('80', T)
  await page.getByTestId('acal792-fenetres').scrollIntoViewIfNeeded()
  const tel = await mesurer()
  noter('792 mesures', { bureau, tel })
  ok(!bureau.petits.length && !tel.petits.length && !bureau.cibles.length && !tel.cibles.length, `c6 : ${J({ bureau, tel })}`)
  await capture(page, 'ACAL792-telephone')

  // c5 — écrêtage : vide sans défaut, un seul saisi ⇒ un seul envoyé, puis les deux, relus.
  await page.setViewportSize(BUREAU)
  await ouvrir(page, cal.id, 'mode=expert&onglet=batterie')
  await expect(forme).toBeVisible(T)
  await page.locator('#acal167-strategie').selectOption('peak_shaving')
  await expect(page.locator('#acal792-part')).toHaveValue('')
  await expect(page.locator('#acal792-plafond')).toHaveValue('')
  await expect(page.getByTestId('acal792-pointe')).toContainText('Vide = aucune borne.')
  await page.locator('#acal792-part').fill('60')
  const un = await enregistrer()
  noter('792 pointe, part seule', { corps: un.corps, statut: un.statut })
  ok(un.corps.batterie.part_effacable_pct === 60 && !('plafond_effacable_kw' in un.corps.batterie), `c5 : ${J(un.corps.batterie)}`)
  await expect(page.getByTestId('acal167-message')).toBeVisible(T)
  await page.locator('#acal792-plafond').fill('3.5')
  const deux = await enregistrer()
  noter('792 pointe, les deux', { corps: deux.corps, statut: deux.statut })
  await expect(page.getByTestId('acal167-message')).toBeVisible(T)
  const range = await persiste()
  noter('792 persisté', range)
  ok(range.part_effacable_pct === 60 && range.plafond_effacable_kw === 3.5, `c5 : persisté ${J(range)}`)
  await page.reload()
  await expect(page.locator('#acal792-part')).toHaveValue('60', T)
  await expect(page.locator('#acal792-plafond')).toHaveValue('3.5')
  await page.getByTestId('acal792-pointe').scrollIntoViewIfNeeded()
  await capture(page, 'ACAL792-pointe')
  expect(ecarts).toEqual([])
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL813 — « sur un champ au sol, choisir juillet affiche “X° pour juillet, Y° pour l'année” et l'écart en kWh ».
//  c1 « Toute l'année » par défaut, inchangé (aucun critère envoyé) .............. affirmée
//  c2 liste des 12 mois, >= 44 px ................................................ affirmée
//  c3 champ au SOL, juillet : les deux inclinaisons et l'écart en kWh ............ affirmée
//  c4 « Appliquer pour ce mois » pose inclinaison ET azimut du mois .............. affirmée (message et document enregistré)
//  c5 téléphone ................................................................. affirmée
// ════════════════════════════════════════════════════════════════════════════
etape('P81.optimiser-mois', ['ACAL813'], async ({ page, context, suivi }) => {
  const ecarts = []
  const ok = tenir(ecarts)
  await page.setViewportSize(BUREAU)
  await carteRefusee(context, suivi)
  const champ = JSON.parse(readFileSync('/home/user/taqinor-os/backend/django_core/apps/calepinage/exemples/champ_sol_sud.json', 'utf8'))
  const cal = await calepinageAvec('813', { ...champ, modules: [{ id: 'm1', pmaxWc: 710 }], consumption: docSud(8).consumption })
  await designerMateriel(cal.id)
  await simuler(cal.id)
  await ouvrir(page, cal.id, 'mode=expert&onglet=optimiser')
  const panneau = page.getByTestId('acal469-panneau')
  await expect(panneau).toBeVisible(T)
  const critere = page.locator('#acal813-critere')
  const options = await critere.locator('option').allInnerTexts()
  noter('813 options', options)
  ok(options.length === 13 && /Toute l.année/.test(options[0]), `c2 : options ${J(options)}`)
  await expect(critere).toHaveValue('')
  const hauteur = (await critere.boundingBox()).height
  ok(hauteur >= 44, `c2 : liste des mois haute de ${hauteur} px`)
  const lancer = async () => {
    await expect(page.getByTestId('acal469-lancer')).toBeEnabled(T)
    const [requete] = await Promise.all([
      page.waitForRequest((r) => r.method() === 'POST' && /balayage|optimis/.test(r.url())),
      page.getByTestId('acal469-lancer').click(),
    ])
    return { url: requete.url().replace(/^https?:\/\/[^/]+/, ''), corps: requete.postData() }
  }
  const annee = await lancer()
  noter('813 requête par défaut', annee)
  ok(!/critere|"mois"/.test(annee.corps ?? ''), `c1 : la requête par défaut porte un critère ${annee.corps}`)
  await expect(page.getByTestId('acal469-grille')).toBeVisible({ timeout: 300_000 })
  await expect(page.getByTestId('acal813-mois')).toHaveCount(0)
  await capture(page, 'ACAL813-annee')
  await critere.selectOption({ index: 7 })
  noter('813 requête juillet', await lancer())
  const mois = page.getByTestId('acal813-mois')
  await expect(mois).toBeVisible({ timeout: 300_000 })
  const phrase = plat(await mois.innerText())
  noter('813 phrase', phrase)
  noter('813 panneau', plat(await panneau.innerText()).slice(0, 900))
  await mois.scrollIntoViewIfNeeded()
  await capture(page, 'ACAL813-juillet')
  ok(/^\d+° .*pour juillet, \d+° .*pour l’année/.test(phrase), `c3 : « ${phrase} »`)
  ok(/[+−-] ?[\d ,]+ ?kWh en juillet/.test(phrase), `c3 : écart en kWh absent « ${phrase} »`)
  const appliquer = page.getByTestId('acal813-appliquer')
  if (!(await appliquer.count())) {
    ok(false, 'c4 : « Appliquer pour ce mois » absent sur un champ au sol')
  } else {
    await appliquer.click()
    const message = page.getByTestId('acal469-message')
    await expect(message).toBeVisible(T)
    await expect(message).not.toContainText('en cours', T)
    const dit = plat(await message.innerText())
    noter('813 message', dit)
    const pose = dit.match(/Inclinaison ([\d,]+) ?° et azimut ([\d,]+) ?° posés sur/)
    ok(Boolean(pose), `c4 : « ${dit} »`)
    await capture(page, 'ACAL813-applique')
    if (pose) {
      const [tilt, azimut] = [pose[1], pose[2]].map((v) => Number(v.replace(',', '.')))
      ok(phrase.startsWith(`${pose[1]}°`), `c4 : inclinaison posée ${pose[1]} absente de la phrase du mois`)
      const lu = () => py(`from apps.calepinage.models import Calepinage
s = Calepinage.objects.get(pk=${Number(cal.id)}).roof_layout['poseSurfaces'][0]
sortie([s.get('tiltDeg'), s.get('rowAzimuthDeg')])`)
      const barre = page.getByTestId('cal-enregistrer-calepinage')
      const bouton = barre.getByRole('button', { name: 'Enregistrer le calepinage' })
      const offert = await expect(bouton).toBeVisible({ timeout: 45_000 }).then(() => true, () => false)
      noter('813 barre après application', { offert, barre: plat(await barre.innerText()), base: await lu() })
      ok(offert, 'c4 : le message demande d’enregistrer, aucun bouton « Enregistrer le calepinage » n’est offert')
      if (offert) {
        const ecritures = []
        const ecoute = (r) => {
          if (r.request().method() !== 'GET' && r.url().includes(`/calepinages/${cal.id}/`)) ecritures.push(`${r.request().method()} ${r.url().replace(/^.*\/calepinages/, '')} ${r.status()}`)
        }
        page.on('response', ecoute)
        await bouton.click()
        await expect(barre.locator('.cal-etat-ok')).toBeVisible({ timeout: 60_000 }).catch(() => {})
        page.off('response', ecoute)
        const enBase = await lu()
        noter('813 enregistrement', { ecritures, barre: plat(await barre.innerText()), base: enBase, attendu: [tilt, azimut] })
        await capture(page, 'ACAL813-enregistre')
        ok(J(enBase) === J([tilt, azimut]), `c4 : enregistré, mais la base porte ${J(enBase)} au lieu de ${J([tilt, azimut])}`)
      }
    }
  }
  await page.setViewportSize(TELEPHONE)
  await ouvrir(page, cal.id, 'mode=expert&onglet=optimiser')
  await critere.selectOption({ index: 7 })
  await lancer()
  await expect(mois).toBeVisible({ timeout: 300_000 })
  await mois.scrollIntoViewIfNeeded()
  await expect(mois).toContainText('kWh en juillet')
  await capture(page, 'ACAL813-telephone')
  expect(ecarts).toEqual([])
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL815 — « réservoir 30 m³, besoin, 2 h de demande ⇒ deux débits différents, côte à côte (empilés, D-ACAL-282) ».
//  c1 sans heures de demande : la carte « direct » nomme le champ (lien) ........ affirmée
//  c2 deux cartes empilées « Pompage direct » / « Avec le réservoir » : débit, mois critique, jours ... affirmée
//  c3 2 h de demande ⇒ débits différents (24 m³ en 2 h = 12,0 m³/h en direct) ... affirmée
//  c4 champ heures >= 44 px, libellé ............................................ affirmée
//  c5 ni prix ni kWc dans la comparaison ........................................ affirmée
//  c6 téléphone, sans débordement ............................................... affirmée
//  NON JOUABLE : la valeur « 2,4 m³/h » de l'exemple (série PVGIS bouchonnée : aucun chiffre réel n'en sort).
// ════════════════════════════════════════════════════════════════════════════
etape('P81.pompage-reservoir', ['ACAL815'], async ({ page, context, suivi }) => {
  const ecarts = []
  const ok = tenir(ecarts)
  await page.setViewportSize(BUREAU)
  await carteRefusee(context, suivi)
  const cal = await calepinageSimule('815')
  const pompe = await py(`from apps.calepinage.models import Calepinage
from apps.calepinage.services.variantes import creer_variante
from apps.stock.selectors import produits_par_type_equipement
c = Calepinage.objects.get(pk=${Number(cal.id)})
creer_variante(c, nom='cloud8-M retenue', roof_layout=c.roof_layout, retenir=True, user=U.objects.get(username='demo_admin'))
p = next(p for p in produits_par_type_equipement(c.company, 'pompe', avec_prix=False)
         if p.nom.startswith('Pompe immergée OSP 30/8 '))
p.pk = None
p.id = None
p._state.adding = True
p.nom = '%s cloud8-M ${uniq('x')}' % p.nom
p.prix_vente = 10000
for champ in ('sku', 'code', 'reference'):
    if getattr(p, champ, None):
        setattr(p, champ, 'c8m-%s' % c.pk)
p.save()
sortie(p.pk)`)
  aNettoyer.produits.push(pompe)
  const forme = page.getByTestId('cal-pompage-form')
  const zone = page.getByTestId('cal-pompage-comparaison')
  const remplir = (cle, v) => page.locator(`#cal-pompage-${cle}`).fill(String(v))
  const calculer = async () => {
    const [reponse] = await Promise.all([
      page.waitForResponse((r) => /\/pompage\/$/.test(r.url()) && r.request().method() === 'POST', { timeout: 200_000 }),
      forme.locator('button[type="submit"]').click(),
    ])
    const corps = await lireJson(reponse, 'pompage')
    noter('815 servi', corps.comparaison_reservoir ?? corps.comparaison)
    return corps
  }
  await ouvrir(page, cal.id, 'mode=expert&onglet=pompage')
  await expect(forme).toBeVisible(T)
  await remplir('hmt_saisie', 60)
  await remplir('debit_souhaite_m3h', 20)
  await remplir('besoin_m3_jour', 24)
  await calculer()
  await expect(zone).toBeVisible(T)
  await expect(zone.locator('[data-option="direct"]')).toContainText('Non calculé')
  await expect(zone.locator('a[href="#cal-pompage-heures_demande_h"]')).toHaveText('Heures par jour où l’on tire l’eau')
  await zone.screenshot({ path: join(CAPTURES, 'P81-ACAL815-sans-heures.png') })
  await remplir('heures_demande_h', 2)
  await remplir('volume_reservoir_m3', 30)
  await calculer()
  await expect(zone.locator('[data-option="direct"]')).toContainText('Débit de conception', T)
  const cartes = async () => ({
    direct: plat(await zone.locator('[data-option="direct"]').innerText()),
    reservoir: plat(await zone.locator('[data-option="avec_reservoir"]').innerText()),
    tout: plat(await zone.innerText()),
  })
  const lu = await cartes()
  noter('815 cartes', lu)
  ok(/^pompage direct/i.test(lu.direct) && /^avec le réservoir/i.test(lu.reservoir), `c2 : titres ${J([lu.direct.slice(0, 30), lu.reservoir.slice(0, 30)])}`)
  const motif = /Débit de conception : ([\d,]+) m³\/h · Mois critique : \S+ · Jours où l.eau manque : \d+/
  const d = lu.direct.match(motif)
  const r = lu.reservoir.match(motif)
  ok(Boolean(d) && Boolean(r), `c2 : ligne attendue absente ${J(lu)}`)
  if (d && r) {
    ok(d[1] === '12,0', `c3 : débit direct « ${d[1]} » pour 24 m³ en 2 h`)
    ok(d[1] !== r[1], `c3 : débits identiques ${d[1]}`)
  }
  ok(!/\b(DH|MAD|Dhs?|TTC|HT|kWc|prix)\b/i.test(lu.tout), `c5 : prix ou kWc dans « ${lu.tout} »`)
  const champ = page.locator('#cal-pompage-heures_demande_h')
  ok((await champ.boundingBox()).height >= 44, 'c4 : champ heures < 44 px')
  ok(/Heures par jour où l.on tire l.eau/i.test(plat(await champ.evaluate((e) => e.labels?.[0]?.innerText ?? ''))), 'c4 : libellé du champ')
  const empile = async () => {
    const a = await zone.locator('[data-option="direct"]').boundingBox()
    const b = await zone.locator('[data-option="avec_reservoir"]').boundingBox()
    return b.y >= a.y + a.height - 1
  }
  ok(await empile(), 'c2 : cartes non empilées au bureau')
  await zone.scrollIntoViewIfNeeded()
  await capture(page, 'ACAL815-bureau')
  await page.setViewportSize(TELEPHONE)
  await page.goto(`/calepinage/${cal.id}/pompage`)
  await deplier(page)
  await expect(forme).toBeVisible(T)
  for (const [cle, v] of [['hmt_saisie', 60], ['debit_souhaite_m3h', 20], ['besoin_m3_jour', 24], ['heures_demande_h', 2], ['volume_reservoir_m3', 30]]) await remplir(cle, v)
  await calculer()
  await expect(zone.locator('[data-option="direct"]')).toContainText('Débit de conception', T)
  await zone.scrollIntoViewIfNeeded()
  ok(await empile(), 'c6 : cartes non empilées au téléphone')
  ok((await page.evaluate(DEPASSEMENT)) <= 0, 'c6 : débordement horizontal')
  await capture(page, 'ACAL815-telephone')
  expect(ecarts).toEqual([])
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL1314 — « Montrer au client » au téléphone.
//  c1 le MÊME constructeur 3D (aucun second) .................................... affirmée (code lu + canevas)
//  c2 trois tuiles lues sur l'enregistré ; valeur absente omise ................. affirmée
//  c3 « Envoyer le lien » partage le lien de proposition existant, sans nouveau lien ... affirmée
//  c4 sans devis : la fiche dit « bouton non proposé » ; le produit le grise avec sa raison (D-ACAL-191) ... affirmée telle que décidée
//  c5 la 3D tourne au doigt ; curseur et Hiver/Été pilotent le soleil ........... affirmée
//  c6 pastille projet, « Glissez un doigt pour tourner autour », note ........... affirmée
//  c7 « Retour au relevé » revient à l'écran précédent .......................... affirmée
//  c8 rien n'est écrit ........................................................... affirmée
//  NON JOUABLE : le verdict « FIDÈLE » face à la maquette (fidélité visuelle non jugée ; capture prise).
// ════════════════════════════════════════════════════════════════════════════
etape('P81.montrer-client', ['ACAL1314'], async ({ page, context, suivi, testInfo }) => {
  const ecarts = []
  const ok = tenir(ecarts)
  await page.setViewportSize(BUREAU)
  await carteRefusee(context, suivi)
  const vue = lire('frontend/src/features/calepinage/client/VueClient.jsx')
  ok(/import\('\.\.\/\.\.\/\.\.\/pages\/ventes\/ToitureDesign'\)/.test(vue) && /<Atelier mode="calepinage"/.test(vue), 'c1 : la vue client ne monte pas l’atelier')
  for (const f of ['VueClient.jsx', 'HabillageClient.jsx', 'DecorClient.jsx', 'partiesClient.jsx']) {
    ok(!/initRoofBuilder|new maplibregl|new THREE\./.test(lire(`frontend/src/features/calepinage/client/${f}`)), `c1 : second constructeur dans ${f}`)
  }
  const cal = await calepinageSimule('1314')
  const telephone = telephoneMobileUnique()
  await py(`from apps.crm.models import Lead
Lead.objects.filter(pk=${Number(cal.lead)}).update(telephone=${J(telephone)})
sortie(1)`)

  const ctx = await page.context().browser().newContext({
    baseURL: testInfo.project.use.baseURL, storageState: await context.storageState(), viewport: TELEPHONE,
    hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: 'fr-FR', timezoneId: 'Africa/Casablanca', serviceWorkers: 'block',
  })
  try {
    const liens = []
    await carteRefusee(ctx, suivi)
    await ctx.route(/https:\/\/(wa\.me|api\.whatsapp\.com)\//, (route) => {
      liens.push(route.request().url())
      return route.fulfill({ status: 200, contentType: 'text/html', body: '<p>WhatsApp bouchonné</p>' })
    })
    const tel = await ctx.newPage()
    suivi.surveiller(tel)
    const ouvrirClient = async (id) => {
      await tel.goto(`/calepinage/${id}/client`)
      await expect(tel.getByTestId('client-tuiles')).toBeVisible(T)
      await expect(tel.getByTestId('client-soleil')).toBeVisible(T)
    }
    const etatDb = () => py(`from apps.calepinage.models import Calepinage
from django.apps import apps
c = Calepinage.objects.get(pk=${Number(cal.id)})
D = apps.get_model('ventes', 'Devis')
S = apps.get_model('ventes', 'ShareLink')
ds = list(D.objects.filter(lead_id=${Number(cal.lead)}).values_list('pk', flat=True))
sortie({'calepinage': [c.layout_hash, str(getattr(c, 'updated_at', ''))], 'devis': len(ds), 'liens': list(S.objects.filter(devis_id__in=ds).values_list('pk', flat=True))})`)

    // c4 — sans devis.
    await ouvrirClient(cal.id)
    const bouton = tel.getByTestId('client-envoyer-lien')
    await expect(bouton).toBeDisabled()
    await expect(tel.locator('#client-lien-raison')).toContainText('Aucun devis n’est lié à ce calepinage')
    await capture(tel, 'ACAL1314-sans-devis')

    suivi.attendre(new RegExp(`/calepinages/${cal.id}/generer-devis/`), 409) // ACAL2091 — question répondue
    await genererDevis(page, cal.id)
    const avant = await etatDb()
    const servi = await resultatDe(page, cal.id)
    await ouvrirClient(cal.id)
    await expect(bouton).toBeEnabled(T)
    const tuiles = {}
    // Les tuiles de production suivent la lecture du résultat : on attend l'état, borné, puis on lit.
    await expect(tel.getByTestId('client-tuile-kwh')).toBeVisible({ timeout: 180_000 }).catch(() => {})
    await expect(tel.getByTestId('client-tuile-couverture')).toBeVisible({ timeout: 60_000 }).catch(() => {})
    for (const cle of ['panneaux', 'kwh', 'couverture', 'kwc']) {
      const t = tel.getByTestId(`client-tuile-${cle}`)
      if (await t.count()) tuiles[cle] = plat(await t.innerText())
    }
    noter('1314 tuiles', tuiles)
    noter('1314 servi', { pose: servi.pose, total: servi.production?.total })
    const nombre = (t) => Number((t?.match(/\d[\d ]*/)?.[0] ?? 'x').replace(/ /g, ''))
    ok(nombre(tuiles.panneaux) === servi.pose.total_modules, `c2 : panneaux « ${tuiles.panneaux} » ≠ ${servi.pose.total_modules}`)
    ok(nombre(tuiles.kwh) === Math.round(servi.production.total.p50_kwh), `c2 : kWh « ${tuiles.kwh} » ≠ ${servi.production.total.p50_kwh}`)
    ok(Boolean(tuiles.couverture) && /%/.test(tuiles.couverture), `c2 : troisième tuile « ${tuiles.couverture} »`)
    await expect(tel.getByTestId('client-projet')).toContainText('Casablanca')
    await expect(tel.getByTestId('client-aide-geste')).toContainText('Glissez un doigt pour tourner autour')
    const note = plat(await tel.getByTestId('client-mention-simulation').innerText())
    noter('1314 note', note)
    ok(/année moyenne à Casablanca/.test(note) && /Les montants figurent dans le devis/.test(note), `c6 : note « ${note} »`)

    await expect(tel.locator('canvas:visible').first()).toBeVisible(T)
    const image = async () => (await tel.screenshot({ clip: { x: 20, y: 150, width: 350, height: 250 } })).toString('base64')
    // Image STABLE : deux prises successives identiques avant tout geste.
    const stable = async () => {
      let derniere = ''
      await expect.poll(async () => { const i = await image(); const pareil = i === derniere; derniere = i; return pareil }, { timeout: 120_000, intervals: [1000] }).toBe(true)
      return derniere
    }
    const depart = await stable()
    await capture(tel, 'ACAL1314-devis')
    const cdp = await ctx.newCDPSession(tel)
    const doigt = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 300 }] })
    await doigt('touchStart', 80)
    for (let x = 100; x <= 320; x += 20) await doigt('touchMove', x)
    await doigt('touchEnd', 320)
    await expect.poll(image, { timeout: 30_000, message: 'c5 : la scène tourne au doigt' }).not.toBe(depart)
    const tournee = await stable()
    await capture(tel, 'ACAL1314-tournee')
    const quand = tel.locator('.cal-client-soleil-quand')
    const avantSaison = plat(await quand.innerText())
    await tel.getByTestId('client-soleil').getByRole('button', { name: 'Hiver' }).click()
    await expect(quand).not.toHaveText(avantSaison)
    const hiver = plat(await quand.innerText())
    const curseur = tel.getByRole('slider', { name: 'Heure du soleil' })
    await curseur.focus()
    for (let i = 0; i < 4; i += 1) await tel.keyboard.press('ArrowRight')
    await expect(quand).not.toHaveText(hiver)
    const heure = plat(await quand.innerText())
    await expect.poll(image, { timeout: 30_000, message: 'c5 : le soleil change la scène' }).not.toBe(tournee)
    noter('1314 soleil', [avantSaison, hiver, heure])
    await capture(tel, 'ACAL1314-hiver')

    // c3 — deux envois : même lien, aucun lien de plus au second.
    const envoyer = async () => {
      const n = liens.length
      await bouton.click()
      await expect.poll(() => liens.length, { timeout: 60_000 }).toBeGreaterThan(n)
      for (const p of ctx.pages()) if (p !== tel) await p.close()
      await expect(bouton).toBeEnabled(T)
      return liens.at(-1)
    }
    const premier = await envoyer()
    const apres1 = await etatDb()
    const second = await envoyer()
    const apres2 = await etatDb()
    const url = (l) => decodeURIComponent(l).match(/https?:\/\/[^\s]*proposition\/[^\s&]+/)?.[0] ?? null
    noter('1314 liens', { avant: avant.liens, apres1: apres1.liens, apres2: apres2.liens, premier: url(premier)?.replace(/proposition\/.*/, 'proposition/…') })
    ok(Boolean(url(premier)) && url(premier) === url(second), 'c3 : deux envois, deux liens différents (ou pas de lien de proposition)')
    ok(apres2.liens.length === apres1.liens.length && apres1.liens.length <= Math.max(avant.liens.length, 1), `c3 : ShareLink ${J([avant.liens, apres1.liens, apres2.liens])}`)
    ok(J(avant.calepinage) === J(apres2.calepinage) && avant.devis === apres2.devis, `c8 : écriture ${J([avant, apres2])}`)

    // c7 — depuis le relevé.
    await tel.goto(`/calepinage/${cal.id}/releve`)
    await tel.getByTestId('releve-voir-3d').click()
    await expect(tel.getByTestId('client-retour-releve')).toContainText('Retour au relevé', T)
    await tel.getByTestId('client-retour-releve').click()
    await expect(tel).toHaveURL(new RegExp(`/calepinage/${cal.id}/releve$`))

    // c2 — valeur absente : ni consommation ni facture ⇒ pas de tuile de part, jamais « 0 % » ni un tiret.
    const { consumption, ...sans } = docSud(8)
    const nu = await calepinageSimule('1314n', {}, sans)
    await py(`from apps.crm.models import Lead
Lead.objects.filter(pk=${Number(nu.lead)}).update(facture_hiver=None)
sortie(1)`)
    await ouvrirClient(nu.id)
    // Simulé mais sans consommation : la tuile kWh DOIT être là, la part DOIT être absente. On attend l'écran fini.
    await expect(tel.getByTestId('client-tuile-kwh')).toBeVisible({ timeout: 180_000 })
    await expect(tel.getByText(/La vue 3D se prépare|Recherche du devis lié/)).toHaveCount(0, { timeout: 120_000 })
    const textes = plat(await tel.getByTestId('client-tuiles').innerText())
    noter('1314 sans facture', { textes, consommation_retiree: Boolean(consumption) })
    await expect(tel.getByTestId('client-tuile-couverture')).toHaveCount(0)
    ok(!/(^| )0 %|—/.test(textes), `c2 : valeur absente remplacée « ${textes} »`)
    await capture(tel, 'ACAL1314-valeurs-absentes')
  } finally {
    await ctx.unrouteAll({ behavior: 'ignoreErrors' })
    await ctx.close()
  }
  expect(ecarts).toEqual([])
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL1280 — cinq pièces partagées de la coque (tuile, pastille, carte, bascule à segments, bouton de pied).
//  c1 les cinq dans UN fichier ; aucune couleur littérale dans leur feuille ...... affirmée (fichiers lus)
//  c2 jetons dans les deux thèmes ............................................... affirmée (fond ou encre qui changent)
//  c3 tailles de texte parmi 12/13/14/15/16/20/28/40 ............................ affirmée
//  c4 pièces interactives : cible >= 44 × 44, dans la tabulation ................ affirmée
//  c5 focus visible et activation au clavier : segment, bouton de pied ......... affirmée ; TUILE : non jouable (aucun écran ne l’emploie)
//  NON JOUABLE en direct : « la pièce n'a pas d'écran propre » — jugée à travers les écrans ci-dessous.
// ════════════════════════════════════════════════════════════════════════════
const TAILLES = [12, 13, 14, 15, 16, 20, 28, 40]
const PIECES = '.cal-tuile, .cal-segmente button, .cal-bouton-or, .cal-bouton-marine'
const mesurerPieces = (page) => page.locator(PIECES).evaluateAll((els) => els.filter((e) => e.checkVisibility({ visibilityProperty: true })).map((e) => {
  e.scrollIntoView({ block: 'nearest' })
  const r = e.getBoundingClientRect(), s = getComputedStyle(e)
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2
  const touche = (dx, dy) => { const t = document.elementFromPoint(cx + dx, cy + dy); return !!t && (t === e || e.contains(t)) }
  const jusqua = (sx, sy) => { let n = 0; while (n < 400 && touche(sx * (n + 1), sy * (n + 1))) n += 1; return n }
  const cible = touche(0, 0) ? [jusqua(-1, 0) + jusqua(1, 0) + 1, jusqua(0, -1) + jusqua(0, 1) + 1] : [Math.round(r.width), Math.round(r.height)]
  const tailles = [...new Set([e, ...e.querySelectorAll('*')].filter((n) => [...n.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())).map((n) => parseFloat(getComputedStyle(n).fontSize)))]
  return { classe: e.matches('.cal-segmente button') ? 'segmente' : e.className.split(' ')[0], texte: e.innerText.replace(/\s+/g, ' ').slice(0, 30), cible, tailles, fond: s.backgroundColor, encre: s.color, inactif: e.disabled, tab: e.tabIndex }
}))
const tabulerVers = async (page, locator) => {
  for (let i = 0; i < 150; i += 1) {
    await page.keyboard.press('Tab')
    if (await locator.evaluate((e) => e === document.activeElement)) return true
  }
  return false
}
const contour = (locator) => locator.evaluate((e) => { const s = getComputedStyle(e); return s.outlineStyle !== 'none' || s.boxShadow !== 'none' })

etape('P81.pieces-coque', ['ACAL1280'], async ({ page, context, suivi }) => {
  const ecarts = []
  const ok = tenir(ecarts)
  await page.setViewportSize(BUREAU)
  await carteRefusee(context, suivi)
  const primitives = lire('frontend/src/features/calepinage/atelier/coque/primitives.jsx')
  for (const piece of ['Tuile', 'Indicateur', 'SectionEtape', 'Segmente', 'BoutonOr']) {
    ok(new RegExp(`export function ${piece}\\b`).test(primitives), `c1 : ${piece} absente de primitives.jsx`)
  }
  const feuille = lire('frontend/src/styles/calepinage/50-coque-atelier.css').replace(/\/\*[\s\S]*?\*\//g, '')
  const litterales = feuille.match(/#[0-9a-fA-F]{3,8}\b(?![\w-])|\b(rgba?|hsla?)\(\s*\d/g)
  ok(!litterales, `c1 : couleurs littérales ${J(litterales)}`)

  const vide = await calepinageAvec('1280v', { version: 2, pin: PIN, zones: [], modules: [] })
  const plein = await calepinageSimule('1280')
  const vues = new Set()
  const relever = async (nom) => {
    await expect(page.locator(PIECES).first()).toBeVisible(T)
    await page.waitForLoadState('networkidle')
    await expect(page.getByText(/lecture…|Chargement…|Raccordement en cours de calcul/)).toHaveCount(0, { timeout: 120_000 })
    const clair = await mesurerPieces(page)
    await capture(page, `ACAL1280-${nom}-clair`)
    await page.evaluate(() => document.documentElement.classList.add('dark'))
    const sombre = await mesurerPieces(page)
    await capture(page, `ACAL1280-${nom}-sombre`)
    await page.evaluate(() => document.documentElement.classList.remove('dark'))
    noter(`1280 ${nom}`, clair.map((c) => [c.classe, c.texte, c.cible, c.tailles]))
    ok(clair.some((c, i) => sombre[i] && (sombre[i].fond !== c.fond || sombre[i].encre !== c.encre)), `c2 ${nom} : aucune pièce ne change en sombre`)
    for (const c of clair) {
      vues.add(c.classe)
      if (c.cible[0] < 44 || c.cible[1] < 44) ecarts.push(`c4 ${nom} : ${c.classe} « ${c.texte} » cible ${c.cible.join('×')}`)
      for (const t of c.tailles) if (!TAILLES.includes(t)) ecarts.push(`c3 ${nom} : ${c.classe} « ${c.texte} » ${t} px`)
      if (!c.inactif && c.tab < 0) ecarts.push(`c4 ${nom} : ${c.classe} « ${c.texte} » hors tabulation`)
    }
  }
  const aller = async (cal, etapeCle) => {
    await page.goto(`/calepinage/${cal.id}`)
    await expect(page.getByTestId('cal-barre-projet')).toBeVisible(T)
    const onglet = page.getByTestId(`cal-etape-${etapeCle}`)
    await expect(async () => {
      await onglet.click()
      await expect(onglet).toHaveAttribute('aria-current', 'step', { timeout: 2000 })
    }).toPass({ timeout: 60_000 })
  }
  await aller(vide, 'toit')
  await relever('toit-vide')
  // La « tuile de choix » n'est employée par aucun écran (aucun importateur de `Tuile` hors primitives.jsx, lu) :
  // son clavier ne se joue pas en direct. On le constate, on ne le maquille pas.
  noter('1280 tuiles sur le toit vide', await page.locator('.cal-tuile').count())
  for (const cle of ['toit', 'panneaux', 'electrique', 'resultats', 'documents']) {
    await aller(plein, cle)
    await relever(cle)
  }
  noter('1280 pièces vues', [...vues])
  noter('1280 pastille et carte', {
    indicateur: await page.locator('.cal-indicateur').count(), section: await page.locator('.cal-section-etape').count(),
  })

  await aller(plein, 'toit')
  await expect(page.getByText(/lecture…|Chargement…/)).toHaveCount(0, { timeout: 120_000 })
  for (const [libelle, touche] of [['3D', 'Enter'], ['Plan', 'Space']]) {
    const segment = page.locator('.cal-segmente button', { hasText: new RegExp(`^${libelle}$`) }).first()
    await expect(segment).toHaveAttribute('aria-pressed', 'false', T)
    ok(await tabulerVers(page, segment), `c5 : segment ${libelle} non atteint`)
    ok(await contour(segment), `c5 : aucun focus visible sur le segment ${libelle}`)
    await page.keyboard.press(touche)
    await expect(segment, `segment ${libelle} activé par ${touche}`).toHaveAttribute('aria-pressed', 'true')
  }
  const pied = page.locator('.cal-bouton-or:not([disabled]):visible').first()
  ok(await pied.count() > 0, 'c5 : aucun bouton de pied à l’étape Toit')
  if (await pied.count()) {
    const libelle = plat(await pied.innerText())
    await page.locator('body').click({ position: { x: 2, y: 2 } })
    ok(await tabulerVers(page, pied), `c5 : bouton « ${libelle} » non atteint`)
    ok(await contour(pied), `c5 : aucun focus visible sur « ${libelle} »`)
    await capture(page, 'ACAL1280-focus-pied')
    const etapeAvant = await page.locator('[data-testid^="cal-etape-"][aria-current="step"]').getAttribute('data-testid')
    await page.keyboard.press('Enter')
    await expect.poll(() => page.locator('[data-testid^="cal-etape-"][aria-current="step"]').getAttribute('data-testid'),
      { timeout: 60_000, message: `c5 : Entrée sur « ${libelle} »` }).not.toBe(etapeAvant)
  }
  expect(ecarts).toEqual([])
})
