// Preuves en direct ACAL, lane « cloud8-H » — base du lot 75 (parcours P75.*).
//   ACAL2170 « Mois par mois » entier à 1440 × 900 (Résultats Guidé, simulation réelle de la pile)
//   ACAL2173 liste : 50 lignes en moins de 5 s sans calcul en file ; ancienne simulation jugée par le calcul actuel
// La série PVGIS de la pile est bouchonnée : aucun CHIFFRE de production n'est jugé, seulement phrases et états.
// Jamais d'`expect.soft` : les écarts sont collectés puis affirmés en fin d'étape.
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, test } from '@playwright/test'
import { API_DJANGO, assurerSessionPage, lireJson, uniq } from '../helpers.js'
import { groupe } from './_oracles.js'
import { RACINE } from './_enregistrement.js'
import { py, fermerDjangoApresTout } from './_django.js'
import { ecranStable, rendu, stable } from './_etats.js'

const etape = groupe('ACAL', ['ACAL2170', 'ACAL2173', 'ACAL1298', 'ACAL1312', 'ACAL1835', 'ACAL2088'])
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
  await page.screenshot({ path: join(CAPTURES, `L75-${nom}.png`), ...options })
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

// ── Données (préfixe cloud8-H) ───────────────────────────────────────────────
async function calepinageAvec(tag, layout) {
  const m = uniq('c8h')
  return py(`import json
from decimal import Decimal as D
from apps.crm.models import Lead
from apps.calepinage.models import Calepinage
from apps.ventes.domain.geometrie import layout_hash
co = ${SOC}
lead = Lead.objects.create(company=co, nom='cloud8-H ${tag} ${m}', ville='Casablanca', type_installation='residentiel', facture_hiver=D('3000'))
lay = json.loads(${J(J(layout))})
c = Calepinage.objects.create(company=co, lead_id=lead.pk, titre='cloud8-H ${tag} ${m}', roof_layout=lay, layout_hash=layout_hash(lay))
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
async function designerMateriel(id, { sansOnduleur = false } = {}) {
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
    choix = {'module_produit': module['id']}
    if not ${sansOnduleur ? 'True' : 'False'}:
        choix['onduleur_produit'] = onduleur['id']
    enregistrer_entree(c, choix, user=U.objects.get(username='demo_admin'))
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
/** Carte refusée (réseau sortant fermé) : fond de repli, comme calepinage-mesures-hauteurs.spec.js. */
async function carteRefusee(context, suivi) {
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    const reelle = await route.fetch()
    const corps = await reelle.json()
    corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-c8h', mapboxToken: null }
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
            sim[cle] = {'valeur': val, 'source': 'societe', 'reference': 'cloud8-H'}
            poses.append(cle)
    p.simulation = sim
    p.save(update_fields=['simulation'])
sortie({'avant': avant, 'apres': essai() if avant else None, 'poses': poses})`)
  if (r.avant) console.log(`[cloud8-H] simulation refusée d'abord (${r.avant}) ; réglages VIDES remplis (profil de départ${r.poses.length ? ` + ${r.poses.join(', ')}` : ''})`)
  return r
}

/** Calepinage complet : toit sud, matériel réel, simulation du service. */
async function calepinageSimule(tag, count = 8) {
  const cal = await calepinageAvec(tag, docSud(count))
  await designerMateriel(cal.id)
  const r = await semerSiVide(cal.id)
  if (r.avant && r.apres) throw new Error(`simulation REFUSÉE même après le semis des vides : ${r.apres}`)
  if (!r.avant) console.log(`[cloud8-H] calepinage ${cal.id} simulé avec les réglages en place`)
  return cal
}

// ════════════════════════════════════════════════════════════════════════════
// ACAL2170 — « Mois par mois » entier à 1440 × 900, série servie par la VRAIE simulation de la pile.
// Même mesure que calepinage-mesures-hauteurs.spec.js « Lot 69 (a) » (non modifié).
// ════════════════════════════════════════════════════════════════════════════
etape('P75.resultats-mois', ['ACAL2170'], async ({ page, context, suivi }) => {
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
    await expect(page.getByTestId('cal-etape-resultats')).toHaveAttribute('aria-current', 'step')
    await expect(page.locator('.cal-coque[data-expert="1"]'), 'mode Guidé').toHaveCount(0)
    const interne = await page.getByTestId('cal-resultats-mois').evaluate((el) => ({
      defile: el.scrollHeight, boite: el.clientHeight, texte: el.innerText.replace(/\s+/g, ' ') }))
    console.log(`[ACAL2170] intérieur du graphique ${J(interne)}`)
    const ecarts = []
    if (!(mesure.mois.hauteur > 40)) ecarts.push(`graphique effondré : ${mesure.mois.hauteur} px`)
    if (interne.defile > interne.boite + 1) ecarts.push(`graphique rogné : contenu ${interne.defile} px dans ${interne.boite} px`)
    if (!mesure.noms || !(mesure.noms.hauteur > 0)) ecarts.push('noms de mois non rendus')
    else {
      if (mesure.noms.bas > mesure.ecran) ecarts.push(`noms de mois hors écran (${mesure.noms.bas} > ${mesure.ecran})`)
      if (mesure.pied && mesure.noms.bas > mesure.pied.haut + 1) ecarts.push(`noms de mois sous le pied (${mesure.noms.bas} > ${mesure.pied.haut})`)
    }
    if (mesure.mois.haut < 0 || mesure.mois.bas > mesure.ecran) ecarts.push('le graphique ne tient pas en entier dans l’écran')
    expect(ecarts).toEqual([])
    await page.waitForLoadState('networkidle', T).catch(() => undefined)
  } finally {
    aNettoyer.push(cal)
  }
})
const aNettoyer = []
test.afterAll(async () => { if (aNettoyer.length) await nettoyer(...aNettoyer).catch(() => undefined) })

// ════════════════════════════════════════════════════════════════════════════
// ACAL2173 — 50 lignes simulées : page servie en moins de 5 s, aucune lecture ne met un calcul en file.
// ════════════════════════════════════════════════════════════════════════════
const JOURNAL_CELERY = '/tmp/claude-0/s/596478613946/scratchpad/celery.log'
const lireJournal = () => (existsSync(JOURNAL_CELERY) ? readFileSync(JOURNAL_CELERY, 'utf8') : null)

async function cinquanteSimules() {
  const tag = uniq('c8hL')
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
        sim[k] = {'valeur': v, 'source': 'societe', 'reference': 'cloud8-H'}
    if vides:
        p.simulation = sim
        p.save(update_fields=['simulation'])
faits = []
debut = time.time()
for i in range(1, 50):
    lead = Lead.objects.create(company=co, nom='cloud8-H 2173-${tag}-%02d' % i, ville='Casablanca', type_installation='residentiel', facture_hiver=D('3000'))
    c = Calepinage.objects.create(company=co, lead_id=lead.pk, titre='cloud8-H 2173-${tag}-%02d' % i, roof_layout=m.roof_layout, layout_hash=m.layout_hash)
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
c = Calepinage.objects.filter(company=${SOC}, titre__startswith='cloud8-H 2173-${tag}-').order_by('-pk').first()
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
# Le lot est partagé avec la seconde variante : le résultat d'origine est rendu au dossier.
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
  await expect(page.getByText(`cloud8-H 2173-${tag}-`, { exact: false }).first()).toBeVisible(T)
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

etape('P75.liste-BUREAU', ['ACAL2173'], async ({ page, suivi }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await jouer2173(page, suivi, 'BUREAU')
})

etape('P75.liste-TEL', ['ACAL2173'], async ({ page, suivi }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await jouer2173(page, suivi, 'TEL')
})

// Ancienne simulation (sans l'onduleur rangé) : la liste ne recompose rien ; l'ouverture du dossier la juge par le
// calcul actuel, et la liste répète ce verdict sans rien recalculer. La cause du périmé (facture du lead, lue par la
// simulation quand le document ne porte pas de consommation) n'est lisible sur aucune colonne de la liste.
etape('P75.ancienne-simulation', ['ACAL2173'], async ({ page, context, suivi }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await carteRefusee(context, suivi)
  const layout = docSud(8)
  delete layout.consumption
  const cal = await calepinageAvec('repli', layout)
  aNettoyer.push(cal)
  // Le kWh mensuel DÉCLARÉ du lead : la seule consommation qui se lit sans redevance de compteur (démo).
  await py(`from decimal import Decimal as D
from apps.crm.models import Lead
sortie({'n': Lead.objects.filter(pk=${Number(cal.lead)}).update(conso_mensuelle_kwh=D('600'))})`)
  await designerMateriel(cal.id)
  const r = await semerSiVide(cal.id)
  if (r.avant && r.apres) throw new Error(`simulation REFUSÉE : ${r.apres}`)
  const retiree = await py(`from decimal import Decimal as D
from apps.calepinage.models import Calepinage
from apps.crm.models import Lead
c = Calepinage.objects.get(pk=${Number(cal.id)})
en_tete = c.resultat.get('simulation') or {}
ancien = en_tete.pop('onduleur_retenu', None)
c.save()
Lead.objects.filter(pk=${Number(cal.lead)}).update(conso_mensuelle_kwh=D('1500'))
sortie({'avait_la_cle': ancien is not None, 'titre': c.titre})`)
  expect(retiree.avait_la_cle).toBe(true)
  const lireListe = async () => {
    const corps = await lireJson(await page.request.get(`${CAL}/calepinages/?page_size=50&q=${encodeURIComponent(retiree.titre)}`, T), 'liste')
    return (corps.results ?? corps).find((x) => x.id === cal.id)
  }
  const avant = await lireListe()
  console.log(`[ACAL2173 ancien] liste AVANT ouverture : production_nature=${avant.production_nature}`)

  const attente = page.waitForResponse((x) => new RegExp(`/calepinages/${cal.id}/resultat/`).test(x.url()), T)
  await ouvrirResultats(page, cal.id)
  const juge = await (await attente).json()
  console.log(`[ACAL2173 ancien] ouverture du dossier : simulation_perimee=${juge.simulation_perimee} motif=${J(juge.motif_perime ?? juge.simulation_motif ?? null)}`)
  expect(juge.simulation_perimee).toBe(true)
  await expect(page.locator('[data-zone="etape-resultats"]')).toContainText(/périmé|à refaire|relancer|n’est plus à jour/i, T)
  await capture(page, 'ACAL2173-ancien-dossier')
  await page.waitForLoadState('networkidle', T).catch(() => undefined)

  await page.goto(`/calepinage?q=${encodeURIComponent(retiree.titre)}`)
  await expect(page.getByTestId('liste-compteur')).toContainText('1', T)
  await expect(page.getByText('simulation à refaire').first()).toBeVisible(T)
  await capture(page, 'ACAL2173-ancien-liste')

  const compte = await py(`from unittest import mock
from celery.app.task import Task
from rest_framework.test import APIClient
from apps.calepinage.services import devis_apercu
cl = APIClient()
cl.force_authenticate(U.objects.get(username='demo_admin'))
apercus, files = [], []
va, vf = devis_apercu.onduleur_du_devis, Task.apply_async
def na(*a, **k):
    apercus.append(1)
    return va(*a, **k)
def nf(self, *a, **k):
    files.append(self.name)
    return vf(self, *a, **k)
natures = []
with mock.patch.object(devis_apercu, 'onduleur_du_devis', na), mock.patch.object(Task, 'apply_async', nf):
    for i in range(3):
        corps = cl.get('/api/django/calepinage/calepinages/', {'q': ${J(retiree.titre)}}, HTTP_HOST='localhost').json()
        natures.append([x['production_nature'] for x in corps.get('results', corps)])
sortie({'apercus': len(apercus), 'files': files, 'natures': natures})`)
  console.log(`[ACAL2173 ancien] trois relectures de la liste : ${J(compte)}`)
  expect(compte.apercus, 'la liste ne recompose rien').toBe(0)
  expect(compte.files).toEqual([])
  expect(compte.natures).toEqual([['simulation_perimee'], ['simulation_perimee'], ['simulation_perimee']])
})

test.afterAll(async () => {
  if (lot2173) await nettoyer(...lot2173.cals)
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL1298 / ACAL1312 / ACAL1835 — l'étape Panneaux guidée, bureau puis tablette.
// ════════════════════════════════════════════════════════════════════════════
const MAQUETTES = join(RACINE, 'docs/audits/l5-calepinage/maquettes-v2')
async function captureMaquette(context, nom, fichier, largeur, hauteur) {
  const p = await context.newPage()
  try {
    await p.setViewportSize({ width: largeur, height: hauteur })
    await p.route(/^https?:/, (r) => r.abort())
    await p.goto(pathToFileURL(join(MAQUETTES, fichier)).href)
    await p.evaluate(() => document.fonts.ready.then(() => true))
    await ecranStable(p)
    await capture(p, nom)
  } finally {
    await p.close()
  }
}

/** Calepinage matériel réel, lead qui DÉCLARE ses kWh (la démo n'a pas de redevance de compteur). */
async function calepinagePanneaux(tag, count) {
  const layout = docSud(count)
  delete layout.consumption
  const cal = await calepinageAvec(tag, layout)
  aNettoyer.push(cal)
  await py(`from decimal import Decimal as D
from apps.crm.models import Lead
sortie({'n': Lead.objects.filter(pk=${Number(cal.lead)}).update(conso_mensuelle_kwh=D('600'), facture_hiver=None)})`)
  const materiel = await designerMateriel(cal.id, { sansOnduleur: true })
  return { ...cal, materiel }
}

async function ouvrirPanneaux(page, id, requete = '') {
  // Une navigation interne encore en vol (juste après l'enregistrement) annule parfois le premier goto : une seule reprise.
  await page.goto(`/calepinage/${id}${requete}`).catch(async (e) => {
    if (!/ERR_ABORTED/.test(e.message)) throw e
    console.log(`[cloud8-H] premier chargement annulé (ERR_ABORTED), repris une fois`)
    await page.waitForLoadState('load', T)
    await page.goto(`/calepinage/${id}${requete}`)
  })
  await expect.poll(() => page.evaluate(() => Boolean(window.__taqinorRoofBooted)), T).toBe(true)
  await expect(page.getByTestId('cal-rail-etapes')).toBeVisible(T)
  await expect(page.locator('#rp9-status')).not.toHaveText(/^Chargement/, T)
  await page.getByTestId('cal-etape-panneaux').click()
  await expect(page.getByTestId('cal-etape-panneaux')).toHaveAttribute('aria-current', 'step', T)
  await expect(page.getByTestId('cal-panneaux-module')).toBeVisible(T)
  await expect(page.locator('#cal-pan-module')).toBeEnabled(T)
  await expect(page.locator('[data-zone="cible-en-calcul"]')).toHaveCount(0, T)
  await expect(page.getByTestId('cal-panneau-etape')).not.toContainText('Lecture de la facture', T)
  await page.waitForLoadState('networkidle', T).catch(() => undefined)
}

const boite = (page, sel) => page.evaluate((s) => {
  const el = document.querySelector(s)
  if (!el) return null
  const r = el.getBoundingClientRect()
  const cs = getComputedStyle(el)
  return { x: Math.round(r.x), y: Math.round(r.y), l: Math.round(r.width), h: Math.round(r.height), rayon: cs.borderTopLeftRadius,
    police: cs.fontSize, graisse: cs.fontWeight, fond: cs.backgroundColor, visible: cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 }
}, sel)
const CLES_TECHNIQUES = /noct_c|uc_w_m2k|bifacialite_pct|\b[a-z]{2,}_[a-z0-9_]{2,}\b/g

etape('P75.panneaux-bureau', ['ACAL1298'], async ({ page, context, suivi }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await carteRefusee(context, suivi)
  const cal = await calepinagePanneaux('1298', 12)
  await ouvrirPanneaux(page, cal.id)
  await expect(page.locator('.cal-coque[data-expert="1"]'), 'mode Guidé').toHaveCount(0)
  await capture(page, 'ACAL1298-BUREAU')
  const ecarts = []
  const panneau = page.getByTestId('cal-panneau-etape')
  const texte = await panneau.innerText()
  console.log(`[ACAL1298] panneau d'étape : ${J(texte.replace(/\s+/g, ' '))}`)
  const ordre = []
  for (const [nom, sel] of [['Étape 2 sur 5', 'text=Étape 2 sur 5'], ['Les panneaux', '[data-testid="cal-panneau-etape-titre"]'],
    ['carte Panneau', '[data-testid="cal-panneaux-module"]'], ['Combien de panneaux ?', 'h2:text-is("Combien de panneaux ?")'],
    ['Couvrir la facture', '[data-testid="cal-panneaux-option-facture"]'], ['Le plus de panneaux', '[data-testid="cal-panneaux-option-max"]'],
    ['Sens de pose', '[data-testid="cal-panneaux-sens-pose"]'], ['bouton or', '[data-testid="cal-action-etape-suivante"]']]) {
    const l = page.locator(sel).first()
    const b = (await l.count()) ? await l.boundingBox() : null
    if (!b) ecarts.push(`absent ou masqué : ${nom}`)
    else ordre.push({ nom, y: Math.round(b.y), bas: Math.round(b.y + b.height) })
  }
  console.log(`[ACAL1298] ordre vertical ${J(ordre)}`)
  for (let i = 1; i < ordre.length; i += 1) if (ordre[i].y < ordre[i - 1].y) ecarts.push(`ordre : ${ordre[i].nom} au-dessus de ${ordre[i - 1].nom}`)
  if (ordre.some((o) => o.bas > 900)) ecarts.push(`sous le pli : ${ordre.filter((o) => o.bas > 900).map((o) => o.nom).join(', ')}`)
  const bouton = (await page.getByTestId('cal-action-etape-suivante').innerText()).replace(/\s+/g, ' ').trim()
  if (!/^Raccorder les panneaux/.test(bouton)) ecarts.push(`bouton or : « ${bouton} »`)
  const ecran = await page.locator('body').innerText()
  const techniques = [...new Set(ecran.match(CLES_TECHNIQUES) ?? [])]
  if (techniques.length) ecarts.push(`clés techniques à l'écran : ${J(techniques)}`)

  // La carte Panneau : liste (nom, puissance, dimensions ; « En stock » seulement si servi).
  const catalogue = await lireJson(await page.request.get(`${CAL}/calepinages/${cal.id}/modules-disponibles/`, T), 'modules')
  const servis = (catalogue.modules ?? []).map((e) => ({ nom: e.module.libelle, stock: e.en_stock === true }))
  await page.locator('#cal-pan-module').click()
  const liste = page.getByRole('listbox', { name: 'Modèles de panneaux' })
  await expect(liste).toBeVisible(T)
  const options = await liste.locator('.cal-pan-option').evaluateAll((els) => els.map((el) => ({
    nom: el.querySelector('.cal-pan-module-nom')?.textContent ?? '', ligne: el.querySelector('.cal-pan-module-ligne')?.textContent ?? '', grise: el.disabled })))
  console.log(`[ACAL1298] ${options.length} options, ex. ${J(options.slice(0, 4))}`)
  for (const o of options.filter((x) => !x.grise)) {
    if (!/\d\s*W/.test(o.ligne)) ecarts.push(`option sans puissance : ${o.nom} « ${o.ligne} »`)
    if (/En stock/.test(o.ligne) && !servis.find((x) => x.nom === o.nom)?.stock) ecarts.push(`« En stock » non servi : ${o.nom}`)
  }
  if (!options.some((o) => /\d[,.]\d+\s*×\s*\d/.test(o.ligne))) ecarts.push('aucune option ne dit ses dimensions')
  await capture(page, 'ACAL1298-BUREAU-liste')
  // La carte FERMÉE dit « En stock » quand c'est servi (maquette : pastille verte « En stock · cotes »).
  const carte = (await page.locator('#cal-pan-module').innerText()).replace(/\s+/g, ' ').trim()
  const nomCarte = (await page.locator('#cal-pan-module .cal-pan-module-nom').innerText()).trim()
  console.log(`[ACAL1298] carte fermée : ${J(carte)} ; servi en stock : ${servis.find((x) => x.nom === nomCarte)?.stock}`)
  if (servis.find((x) => x.nom === nomCarte)?.stock && !/En stock/.test(carte)) ecarts.push(`carte fermée sans « En stock » alors que le produit est servi en stock : « ${carte} »`)

  // Persistance : un autre panneau écrit le module au document ; rechargé, le même.
  const actuel = (await page.locator('#cal-pan-module .cal-pan-module-nom').innerText()).trim()
  const autre = options.find((o) => !o.grise && o.nom !== actuel && !/^cloud/i.test(o.nom) && /En stock/.test(o.ligne))
  expect(autre, 'un second panneau sélectionnable').toBeTruthy()
  await liste.locator('.cal-pan-option', { hasText: autre.nom }).first().click()
  await expect(page.locator('#cal-pan-module .cal-pan-module-nom')).toHaveText(autre.nom, T)
  const enregistrer = page.locator('[data-testid="cal-enregistrer-calepinage"] button.cal-bouton-enregistrer')
  await expect(enregistrer).toBeEnabled(T)
  const depart = Date.now()
  await enregistrer.click()
  // L'écran finit SON enregistrement avant qu'on recharge : partir pendant qu'il écrit annule la navigation.
  const barre = page.locator('[data-testid="cal-barre-projet"]')
  await stable(() => barre.innerText(), { pas: 500 })
  await expect(barre).not.toContainText(/Enregistrement/, { timeout: 180000 })
  console.log(`[ACAL1298] enregistrement fini à l'écran en ${Math.round((Date.now() - depart) / 1000)} s ; barre ${J((await barre.innerText()).replace(/\s+/g, ' '))}`)
  const lireDoc = () => py(`from apps.calepinage.models import Calepinage
lay = Calepinage.objects.get(pk=${Number(cal.id)}).roof_layout
mods = {m.get('id'): m.get('libelle') for m in lay.get('modules') or []}
sortie({'pans': [mods.get((z.get('geometry') or {}).get('moduleId') or z.get('moduleId')) for z in lay.get('zones') or []]})`)
  await expect.poll(async () => (await lireDoc()).pans.join('|'), T).toBe(autre.nom)
  await page.waitForLoadState('networkidle', T).catch(() => undefined)
  await ouvrirPanneaux(page, cal.id)
  await expect(page.locator('#cal-pan-module .cal-pan-module-nom')).toHaveText(autre.nom, T)
  console.log(`[ACAL1298] persistance : « ${actuel} » → « ${autre.nom} », document et écran rechargé concordent`)

  // Observation : l'entrée « Module par défaut de l'atelier » de la liste change-t-elle quelque chose ?
  const defaut = options.find((o) => /^Module par défaut/.test(o.nom))
  if (defaut) {
    await page.locator('#cal-pan-module').click()
    await liste.locator('.cal-pan-option', { hasText: defaut.nom }).first().click()
    await stable(() => page.locator('#cal-pan-module').innerText())
    console.log(`[ACAL1298] après clic « ${defaut.nom} » (depuis « ${autre.nom} ») la carte dit : ${J((await page.locator('#cal-pan-module').innerText()).replace(/\s+/g, ' ').trim())} (liste : ${J(defaut)})`)
  }

  // Mode Expert : les fiches incomplètes se rouvrent.
  // Par le sélecteur du bandeau, comme l'utilisateur (un goto sur une page modifiée est annulé par l'avertissement de départ).
  await page.getByTestId('cal-barre-projet').getByRole('button', { name: 'Expert', exact: true }).click()
  await expect(page.locator('.cal-coque[data-expert="1"]')).toHaveCount(1, T)
  if (await page.getByTestId('cal-etape-panneaux').isVisible()) await page.getByTestId('cal-etape-panneaux').click()
  await page.waitForLoadState('networkidle', T).catch(() => undefined)
  await stable(() => page.locator('[data-testid^="cal-fiches-"]').evaluateAll((els) => els.map((e) => e.dataset.testid)), { pas: 1500 })
  await capture(page, 'ACAL1298-EXPERT')
  const fiches = await page.locator('[data-testid^="cal-fiches-"]').evaluateAll((els) => els.map((e) => e.dataset.testid))
  console.log(`[ACAL1298] expert : ${J(fiches)}`)
  if (!fiches.length) ecarts.push('mode Expert : aucune zone cal-fiches-*')
  await captureMaquette(context, 'ACAL1298-MAQUETTE', 'Panneaux.dc.html', 1440, 900)
  expect(ecarts).toEqual([])
})

test.describe('tablette 1180 × 820 tactile', () => {
  test.use({ viewport: { width: 1180, height: 820 }, hasTouch: true })

  etape('P75.panneaux-tablette', ['ACAL1312', 'ACAL1835'], async ({ page, context, suivi }) => {
    await carteRefusee(context, suivi)
    const cal = await calepinagePanneaux('1835', 30)
    await ouvrirPanneaux(page, cal.id)
    await capture(page, 'ACAL1835-TABLETTE')
    const ecarts = []
    const rail = await boite(page, '[data-testid="cal-rail-etapes"]')
    const tuiles = await page.locator('[data-testid="cal-rail-etapes"] [data-testid^="cal-etape-"]').evaluateAll((els) => els.map((el) => {
      const r = el.getBoundingClientRect()
      // Libellés VUS seulement (les mots réservés aux lecteurs d'écran, 1 × 1, ne comptent pas).
      const vus = [...el.querySelectorAll('*')].filter((n) => [...n.childNodes].some((t) => t.nodeType === 3 && t.textContent.trim()))
        .filter((n) => { const b = n.getBoundingClientRect(); return b.width > 2 && b.height > 2 && getComputedStyle(n).visibility !== 'hidden' })
      return { cle: el.dataset.testid, tag: el.tagName, l: Math.round(r.width), h: Math.round(r.height), fond: getComputedStyle(el).backgroundColor,
        vus: vus.map((n) => n.textContent.trim()), actif: el.getAttribute('aria-current') }
    }).filter((t) => t.tag === 'BUTTON'))
    const panneau = await boite(page, '[data-testid="cal-panneau-etape"]')
    const barre = await boite(page, '[data-testid="cal-barre-projet"]')
    const scene = await boite(page, '#rp9-studio-scene')
    const bouton = await boite(page, '[data-testid="cal-action-etape-suivante"]')
    const facture = await boite(page, '[data-testid="cal-panneaux-option-facture"]')
    const max = await boite(page, '[data-testid="cal-panneaux-option-max"]')
    const module = await boite(page, '#cal-pan-module')
    const soleil = await boite(page, '[data-testid="cal-carte-soleil"]')
    const poignee = await boite(page, '.cal-tiroir-poignee[data-bord="gauche"]')
    console.log(`[tablette] rail ${J(rail)}`)
    console.log(`[tablette] tuiles ${J(tuiles)}`)
    console.log(`[tablette] panneau ${J(panneau)} poignée ${J(poignee)}`)
    console.log(`[tablette] barre ${J(barre)} carte ${J(scene)} soleil ${J(soleil)}`)
    console.log(`[tablette] bouton ${J(bouton)}`)
    console.log(`[tablette] module ${J(module)} facture ${J(facture)} max ${J(max)}`)
    const controles = await page.evaluate(() => {
      // Seuls les contrôles réellement ATTEIGNABLES au doigt (un élément recouvert ou masqué par opacité ne compte pas).
      const vus = [...document.querySelectorAll('button, a[href], input, select, textarea, summary, [role=tab]')].filter((el) => {
        const cs = getComputedStyle(el)
        const r = el.getBoundingClientRect()
        return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0
          && r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth
          && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
      })
      return { n: vus.length, liste: vus.map((el) => `${el.tagName.toLowerCase()}:${(el.getAttribute('aria-label') || el.innerText || el.id || el.type || '').replace(/\s+/g, ' ').trim().slice(0, 28)}`),
        debordement: document.documentElement.scrollWidth > window.innerWidth + 1 }
    })
    console.log(`[tablette] ${controles.n} contrôles : ${J(controles.liste)}`)
    console.log(`[tablette] écran : ${J((await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 1500))}`)
    if (tuiles.some((t) => t.vus.some((v) => v.replace(/[\d✓]/g, '').trim()))) ecarts.push(`rail avec libellés : ${J(tuiles.map((t) => t.vus))}`)
    if (rail && Math.abs(rail.l - 68) > 2) ecarts.push(`rail ${rail.l} px (attendu 68)`)
    if (tuiles.some((t) => Math.abs(t.l - 52) > 2 || Math.abs(t.h - 52) > 2)) ecarts.push(`tuiles ${J(tuiles.map((t) => `${t.l}x${t.h}`))} (attendu 52)`)
    if (!panneau || Math.abs(panneau.l - 344) > 2) ecarts.push(`panneau ${panneau?.l} px (attendu 344)`)
    if (panneau && 1180 - (panneau.x + panneau.l) > 24) ecarts.push(`panneau pas à droite (x=${panneau.x})`)
    if (!poignee?.visible) ecarts.push('poignée de repli absente')
    if (!barre || Math.abs(barre.x - 16) > 2 || Math.abs(barre.y - 16) > 2 || Math.abs(barre.l - 1148) > 2 || Math.abs(barre.h - 60) > 2 || barre.rayon !== '18px') {
      ecarts.push(`bandeau ${J(barre && [barre.x, barre.y, barre.l, barre.h, barre.rayon])} (attendu 16,16,1148,60,18px)`)
    }
    if (!bouton || Math.abs(bouton.h - 56) > 1 || bouton.rayon !== '15px' || bouton.police !== '16px' || bouton.graisse !== '700') {
      ecarts.push(`bouton ${J(bouton && [bouton.h, bouton.rayon, bouton.police, bouton.graisse])} (attendu 56,15px,16px,700)`)
    }
    for (const [nom, c] of [['facture', facture], ['max', max]]) {
      if (!c || Math.abs(c.h - 78) > 6) ecarts.push(`carte ${nom} ${c?.l}x${c?.h} (plan : 340x78)`)
    }
    if (controles.n > 22) ecarts.push(`${controles.n} contrôles visibles (≤ 22)`)
    if (controles.debordement) ecarts.push('débordement horizontal')
    // Carte du soleil : légende et lecteur CÔTE À CÔTE en bas de la carte.
    const legende = await boite(page, '.cal-pan-legende')
    const lecteur = await boite(page, '.cal-pan-lecteur')
    const ancres = await page.evaluate(() => [...document.querySelectorAll('a[href]')].filter((a) => !a.innerText.trim() && a.getBoundingClientRect().width > 0)
      .map((a) => a.outerHTML.slice(0, 160)))
    console.log(`[tablette] légende ${J(legende)} lecteur ${J(lecteur)}`)
    console.log(`[tablette] ancres sans texte ${J(ancres)}`)
    if (!legende || !lecteur || Math.abs((legende.y + legende.h) - (lecteur.y + lecteur.h)) > 8 || legende.x + legende.l > lecteur.x) {
      ecarts.push(`légende et lecteur du soleil pas côte à côte : légende ${J(legende && [legende.x, legende.y, legende.l, legende.h])}, lecteur ${J(lecteur && [lecteur.x, lecteur.y, lecteur.l, lecteur.h])}`)
    }

    // La poignée replie puis rouvre au doigt.
    const poig = page.locator('.cal-tiroir-poignee[data-bord="gauche"]')
    if (await poig.count()) {
      await poig.tap()
      await expect(poig).toHaveAttribute('aria-expanded', 'false', T)
      await rendu(page)
      const replie = { panneau: await boite(page, '[data-testid="cal-panneau-etape"]'), scene: await boite(page, '#rp9-studio-scene') }
      console.log(`[tablette] replié ${J(replie)}`)
      await capture(page, 'ACAL1312-TABLETTE-replie')
      if (await page.getByTestId('cal-panneaux-module').isVisible()) {
        const b = await page.getByTestId('cal-panneaux-module').boundingBox()
        if (b && b.x < 1180) ecarts.push('replié : le contenu du panneau reste à l’écran')
      }
      await poig.tap()
      await expect(poig).toHaveAttribute('aria-expanded', 'true', T)
      await expect(page.getByTestId('cal-panneaux-module')).toBeInViewport(T)
    }
    await capture(page, 'ACAL1312-TABLETTE')
    await captureMaquette(context, 'ACAL1835-MAQUETTE', 'Tablette.dc.html', 1180, 820)

    // Rien ne change à 1440 × 900 : rail avec libellés, pas de poignée flottante sur le panneau à droite hors norme.
    await page.setViewportSize({ width: 1440, height: 900 })
    await ouvrirPanneaux(page, cal.id)
    const large = { rail: await boite(page, '[data-testid="cal-rail-etapes"]'), panneau: await boite(page, '[data-testid="cal-panneau-etape"]') }
    console.log(`[tablette] à 1440 × 900 : ${J(large)}`)
    await capture(page, 'ACAL1312-BUREAU-1440')
    expect(ecarts).toEqual([])
  })
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL2088 — rejeux du lot 24 sur la base servie (la page publique apps/web n'est pas servie ici).
// ════════════════════════════════════════════════════════════════════════════
const RETRAITS_RIVE = { retraits_par_arete: [{ type: 'rive', retrait_m: 0.8, source: 'cloud8-H rejeu ACAL1504' }] }
const lireDocument = (id) => py(`from apps.calepinage.models import Calepinage
lay = Calepinage.objects.get(pk=${Number(id)}).roof_layout
sortie(lay)`)
const resumePans = (doc) => (doc.zones ?? []).map((z) => ({
  id: z.id, type: z.roofType ?? null, pente: z.pitchDeg, face: z.facingAzimuthDeg, existant: z.existant ?? false,
  module: z.geometry?.moduleId ?? z.moduleId ?? null, moduleZone: z.moduleId ?? null, n: z.geometry?.count ?? null,
}))

async function ouvrirExpert(page, id) {
  await page.goto(`/calepinage/${id}?mode=expert`)
  await expect.poll(() => page.evaluate(() => Boolean(window.__taqinorRoofBooted)), T).toBe(true)
  await expect(page.locator('#rp9-status')).not.toHaveText(/^Chargement/, T)
  await page.waitForLoadState('networkidle', T).catch(() => undefined)
}

async function enregistrerAtelier(page, id) {
  const reponse = page.waitForResponse((r) => r.url().includes(`/calepinages/${id}/layout/`) && r.request().method() !== 'GET', T)
  await page.getByTestId('cal-enregistrer-calepinage').getByRole('button', { name: /Enregistrer le calepinage/ }).click()
  const r = await reponse
  expect(r.status(), 'enregistrement du calepinage').toBeLessThan(300)
  await expect(page.getByTestId('cal-barre-projet')).not.toContainText(/Enregistrement/, T)
  await page.waitForLoadState('networkidle', T).catch(() => undefined)
}

async function creerParCotes(page, longueur, largeur) {
  const cotes = page.locator('#rp9-toit-cotes')
  await cotes.getByLabel('Longueur (m)').fill(longueur)
  await cotes.getByLabel('Largeur (m)').fill(largeur)
  await cotes.getByLabel('Orientation (°)').fill('180')
  await cotes.getByRole('button', { name: 'Créer le toit' }).click()
  await expect(page.locator('#rp9-status')).toContainText('Toit créé', T)
  await ecranStable(page)
}

const texteDe = async (page, sel) => ((await page.locator(sel).first().textContent().catch(() => '')) ?? '').replace(/\s+/g, ' ').trim()
const reglagesSociete = (valeur) => py(`import json
from apps.calepinage.models import ParametresCalepinage
p = ParametresCalepinage.objects.filter(company=${SOC}).first() or ParametresCalepinage.objects.create(company=${SOC})
avant = p.degagements
nouveau = json.loads(${J(J(valeur))})
p.degagements = nouveau
p.save(update_fields=['degagements'])
sortie({'avant': avant})`)

etape('P75.rejeu-retraits', ['ACAL2088'], async ({ page, context, suivi }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await carteRefusee(context, suivi)
  const petit = await calepinageAvec('2088-549', { version: 2, pin: PIN, zones: [] })
  const grand = await calepinageAvec('2088-1504', { version: 2, pin: PIN, zones: [] })
  const ecarts = []
  const { avant } = await reglagesSociete(RETRAITS_RIVE)
  console.log(`[ACAL2088 retraits] dégagements société AVANT ${J(avant)}`)
  try {
    await ouvrirExpert(page, petit.id)
    await creerParCotes(page, '3', '1,5')
    const note = await texteDe(page, '#rp9-need-note')
    console.log(`[ACAL549] statut « ${await texteDe(page, '#rp9-status')} » ; note « ${note} » ; toit plat pressé ${await page.locator('[data-rooftype="flat"]').first().getAttribute('aria-pressed')}`)
    // Retraits de la société écrits PAR ARÊTE : la phrase nomme les retraits saisis (reformulation ACAL1966).
    if (!/Aucun module\s*:.*retrait.*0,80 m.*1,50 m de large/.test(note)) ecarts.push(`549/1504 cause : « ${note} »`)
    // La cause n'est rangée au document que pour un besoin > 0 : saisi au champ « Panneaux nécessaires ».
    await page.locator('#rp9-need-input').fill('4')
    await page.locator('#rp9-need-input').press('Tab')
    await ecranStable(page)
    console.log(`[ACAL549] besoin saisi 4 : note « ${await texteDe(page, '#rp9-need-note')} »`)
    await page.evaluate(() => window.scrollTo(0, 0))
    await capture(page, 'ACAL2088-549-pan-vide')
    await enregistrerAtelier(page, petit.id)
    const doc = await lireDocument(petit.id)
    console.log(`[ACAL549] document motifsPansVides ${J(doc.motifsPansVides ?? null)}`)
    console.log(`[ACAL1504] document arêtes ${J((doc.zones ?? []).map((z) => z.edges ?? null))}`)
    if (!doc.motifsPansVides || !/retraits? (de rive|saisis)/.test(J(doc.motifsPansVides))) ecarts.push(`549 motifsPansVides non écrit : ${J(doc.motifsPansVides ?? null)}`)
    const aretes = (doc.zones ?? []).flatMap((z) => z.edges ?? [])
    const poses = doc.zones?.[0]?.geometry?.count ?? 0
    console.log(`[ACAL1504] 3 × 1,5 : panneaux au document ${poses}`)
    if (poses !== 0) ecarts.push(`1504 : ${poses} panneau(x) sur le 3 × 1,5 m`)
    if (!aretes.some((a) => a.retraitM === 0.8)) ecarts.push(`1504 : aucun retraitM 0,8 écrit sur une arête (${J(aretes)})`)
    await ouvrirExpert(page, petit.id)
    const relue = await texteDe(page, '#rp9-need-note')
    console.log(`[ACAL549] note après rechargement « ${relue} »`)
    if (!/Aucun module\s*:.*retraits? (de rive|saisis)/.test(relue)) ecarts.push(`549 après rechargement : « ${relue} »`)

    await ouvrirExpert(page, grand.id)
    await creerParCotes(page, '10', '7')
    await enregistrerAtelier(page, grand.id)
    const docGrand = await lireDocument(grand.id)
    console.log(`[ACAL1504] 10×7 ${J(resumePans(docGrand))} arêtes ${J((docGrand.zones ?? []).map((z) => z.edges ?? null))} ; note « ${await texteDe(page, '#rp9-need-note')} »`)
    if (!((docGrand.zones?.[0]?.geometry?.count ?? 0) > 0)) ecarts.push(`1504 : le toit 10×7 n’a aucun panneau (${J(resumePans(docGrand))})`)
    await page.evaluate(() => window.scrollTo(0, 0))
    await capture(page, 'ACAL2088-1504-toit-10x7')
  } finally {
    await reglagesSociete(avant)
    console.log('[ACAL2088 retraits] dégagements société restaurés')
  }
  expect(ecarts).toEqual([])
})

const carre = (dx) => PAN_A.map(([x, y]) => [Number((x + dx).toFixed(6)), y])
const troisPans = () => ({
  version: 2,
  pin: PIN,
  modules: [{ id: 'm1', pmaxWc: 710 }],
  zones: [['z1', -0.0003, 'flat', 17, 216], ['z2', 0, 'pitched', 15, 180], ['z3', 0.0003, 'pitched', 15, 180]].map(([id, dx, roofType, pitchDeg, az], i) => ({
    id, label: `PAN-${i + 1}`, vertices: carre(dx), roofType, pitchDeg, facingAzimuthDeg: az,
    geometry: { count: 6, azimuthDeg: az, tiltDeg: pitchDeg, family: 'south', flush: roofType !== 'flat', moduleId: 'm1' },
  })),
  consumption: docSud(1).consumption,
})

etape('P75.rejeu-report', ['ACAL2088'], async ({ page, context, suivi }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await carteRefusee(context, suivi)
  const cal = await calepinageAvec('2088-554', troisPans())
  await designerMateriel(cal.id, { sansOnduleur: true })
  // La zone 1 porte un AUTRE module que les zones 2 et 3 (sinon « le module est copié » ne se voit pas).
  const deux = await py(`from apps.calepinage.models import Calepinage
from apps.stock.selectors_fiche_technique import produits_modules_qs
from apps.ventes.domain.geometrie import layout_hash
c = Calepinage.objects.get(pk=${Number(cal.id)})
lay = c.roof_layout
actuel = lay['modules'][0]
autre = next(p for p in produits_modules_qs(c.company) if p.pk != actuel.get('produitId') and not p.nom.lower().startswith('cloud') and '710' in p.nom)
second = dict(actuel, id='produit-%d' % autre.pk, produitId=autre.pk, libelle=autre.nom)
lay['modules'].append(second)
z = lay['zones'][0]
z['geometry']['moduleId'] = second['id']
z['moduleId'] = second['id']
for x in lay['zones'][1:]:
    x['moduleId'] = actuel['id']
c.roof_layout, c.layout_hash = lay, layout_hash(lay)
c.save(update_fields=['roof_layout', 'layout_hash'])
sortie({'un': second['libelle'], 'autres': actuel['libelle']})`)
  const ecarts = []
  const lignes = page.locator('#rp9-areas-list > li')
  console.log(`[ACAL554] modules ${J(deux)} ; tableau des pans : ${J(await lignes.allInnerTexts())}`)
  await ouvrirExpert(page, cal.id)
  for (const i of [1, 2, 0]) {
    await page.locator('#rp9-areas-list > li').nth(i).getByRole('button', { name: 'Voir' }).click()
    await ecranStable(page)
  }
  await enregistrerAtelier(page, cal.id)
  const origine = resumePans(await lireDocument(cal.id))
  await page.locator('#rp9-areas-list [data-area-report]').first().click()
  const boitePans = page.locator('#rp9-pan-report')
  await expect(boitePans).toBeVisible(T)
  for (const c of await boitePans.locator('input[type="checkbox"]').all()) await c.check()
  await boitePans.locator('[data-report="ok"]').click()
  const avert = await texteDe(page, '#rp9-pan-report')
  console.log(`[ACAL554] boîte « ${avert} »`)
  if (!/2 pans seront re-pavés/.test(avert)) ecarts.push(`554 confirmation : « ${avert} »`)
  await capture(page, 'ACAL2088-554-confirmation')
  await boitePans.locator('[data-report="ok"]').click()
  await expect(page.locator('#rp9-status')).toContainText('appliqués', T)
  await ecranStable(page)
  await page.evaluate(() => window.scrollTo(0, 0))
  await capture(page, 'ACAL2088-554-apres')
  await enregistrerAtelier(page, cal.id)
  const apres = resumePans(await lireDocument(cal.id))
  console.log(`[ACAL554] AVANT ${J(origine)}\n[ACAL554] APRÈS ${J(apres)}`)
  for (const p of apres.slice(1)) {
    for (const cle of ['type', 'pente', 'face', 'module']) if (p[cle] !== apres[0][cle]) ecarts.push(`554 ${p.id} ${cle} non copié : ${p[cle]} ≠ ${apres[0][cle]}`)
  }
  await page.getByRole('button', { name: 'Annuler la dernière action' }).first().click()
  await ecranStable(page)
  console.log(`[ACAL554] après ↶ statut « ${await texteDe(page, '#rp9-status')} »`)
  await enregistrerAtelier(page, cal.id)
  const rendu = resumePans(await lireDocument(cal.id))
  console.log(`[ACAL554] RENDU ${J(rendu)}`)
  for (const [i, p] of rendu.entries()) {
    for (const cle of ['type', 'pente', 'face', 'module']) if (p[cle] !== origine[i][cle]) ecarts.push(`554 ↶ ${p.id} ${cle} : ${p[cle]} ≠ ${origine[i][cle]}`)
  }

  if (rendu.some((p, i) => p.n !== origine[i].n)) ecarts.push(`554 ↶ pose non rendue : ${J(rendu.map((p) => p.n))} au lieu de ${J(origine.map((p) => p.n))}`)

  // ── ACAL574 — pan existant : ses modules ne se modifient pas (pan actif = celui ouvert au chargement).
  await ouvrirExpert(page, cal.id)
  await page.locator('#rp9-areas-window summary', { hasText: 'Pan existant' }).first().click()
  await page.locator('#rp9-pan-existant').check()
  await ecranStable(page)
  const lire574 = async () => ({
    pente: await texteDe(page, '#rp9-pitch-value'), statut: await texteDe(page, '#rp9-status'),
    erreur: await texteDe(page, '#rp9-pan-geometry-erreur'), pans: await lignes.allInnerTexts(),
  })
  const depart = await lire574()
  console.log(`[ACAL574] case cochée ${J(depart)}`)
  const disposition = page.locator('#rp9-layout-toggle')
  const gris = (await disposition.count()) ? await disposition.isDisabled() : null
  const motif = await texteDe(page, '#rp9-layout-toggle-motif')
  console.log(`[ACAL574] « Déplacer les panneaux » grisé ${gris} motif « ${motif} »`)
  if (gris !== true || !/pan existant/.test(motif)) ecarts.push(`574 « Déplacer les panneaux » : grisé=${gris} motif « ${motif} »`)
  await page.locator('#rp9-pan-rotation').fill('10')
  await page.locator('#rp9-pan-pivoter').click()
  await ecranStable(page)
  const pivot = await lire574()
  console.log(`[ACAL574] pivoter ${J(pivot)}`)
  if (!/pan existant/.test(`${pivot.erreur} ${pivot.statut}`)) ecarts.push(`574 pivot sans motif : ${J(pivot)}`)
  const curseur = page.locator('#rp9-pitch-range')
  if (await curseur.isVisible()) await curseur.fill('30')
  else {
    console.log('[ACAL574] curseur de pente masqué (pan plat) : puce d’inclinaison 15° à la place')
    await page.getByRole('button', { name: '15°', exact: true }).first().click()
  }
  await ecranStable(page)
  const pente = await lire574()
  console.log(`[ACAL574] pente ${J(pente)}`)
  if (pente.pente !== depart.pente) ecarts.push(`574 pente appliquée : ${depart.pente} → ${pente.pente}`)
  const plat = page.locator('[data-rooftype="flat"]').first()
  const enPente = page.locator('[data-rooftype="pitched"]').first()
  const typeAvant = `${await plat.getAttribute('aria-pressed')}/${await enPente.getAttribute('aria-pressed')}`
  const cible = (await plat.getAttribute('aria-pressed')) === 'true' ? enPente : plat
  if (await cible.isVisible()) await cible.click()
  await ecranStable(page)
  const typeApres = `${await plat.getAttribute('aria-pressed')}/${await enPente.getAttribute('aria-pressed')}`
  console.log(`[ACAL574] type de toit plat/pente ${typeAvant} → ${typeApres} ; ${J(await lire574())}`)
  if (typeApres !== typeAvant) ecarts.push(`574 type de toit changé sur un pan existant : ${typeAvant} → ${typeApres}`)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.locator('#rp9-pan-largeur').fill('5')
  await page.locator('#rp9-pan-coter').click()
  await ecranStable(page)
  const cotes = await lire574()
  console.log(`[ACAL574] redimensionner erreur « ${cotes.erreur} » statut « ${cotes.statut} »`)
  if (!/pan existant/.test(cotes.erreur)) ecarts.push(`574 redimensionnement sans motif : « ${cotes.erreur} »`)
  await capture(page, 'ACAL2088-574-pan-existant')
  await enregistrerAtelier(page, cal.id)
  const fin = resumePans(await lireDocument(cal.id))
  console.log(`[ACAL574] document après les gestes ${J(fin)}`)
  if (!fin[0].existant || fin[0].n !== rendu[0].n || fin[0].type !== rendu[0].type || fin[0].module !== rendu[0].module) ecarts.push(`574 pan 1 modifié : ${J(rendu[0])} → ${J(fin[0])}`)
  expect(ecarts).toEqual([])
})

etape('P75.rejeu-soleil', ['ACAL2088'], async ({ page, context, suivi }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await carteRefusee(context, suivi)
  const doc = docSud(30)
  doc.zones[0].obstacles = [{ id: 'o1', centerLng: -7.5898, centerLat: 33.57308, lengthM: 1.5, widthM: 1.5, type: 'cheminee', heightM: 3 }]
  const cal = await calepinageAvec('2088-1408', doc)
  await designerMateriel(cal.id, { sansOnduleur: true })
  const ecarts = []
  await ouvrirPanneaux(page, cal.id)
  const bascule = page.getByRole('button', { name: 'Ensoleillement de chaque panneau' }).first()
  await expect(bascule).toBeVisible(T)
  const zone = async () => page.locator('#rp9-map').screenshot()
  const etat = async () => `${await bascule.getAttribute('aria-pressed')} « ${await texteDe(page, '#rp9-heatmap-note')} »`
  console.log(`[ACAL1408] à l'entrée ${await etat()}`)
  if ((await bascule.getAttribute('aria-pressed')) === 'true') await bascule.click()
  await expect(bascule).toHaveAttribute('aria-pressed', 'false', T)
  await ecranStable(page, 2000)
  const sans = await zone()
  await capture(page, 'ACAL2088-1408-sans')
  await bascule.click()
  await expect(bascule).toHaveAttribute('aria-pressed', 'true', T)
  await ecranStable(page, 2000)
  const avec = await zone()
  console.log(`[ACAL1408] après ${await etat()}`)
  await capture(page, 'ACAL2088-1408-avec')
  if (sans.equals(avec)) ecarts.push('1408 : la bascule ne change rien à l’image de la carte')
  for (const saison of ['Été', 'Hiver']) {
    const b = page.getByTestId('cal-carte-soleil').getByRole('button', { name: saison, exact: true })
      .or(page.getByTestId('cal-carte-soleil').getByRole('radio', { name: saison, exact: true })).first()
    if (!(await b.isVisible().catch(() => false))) { ecarts.push(`1515 : bouton ${saison} absent`); continue }
    await b.click()
    await ecranStable(page, 2000)
    console.log(`[ACAL1515] ${saison} : bascule ${await etat()}`)
    await capture(page, `ACAL2088-1515-${saison === 'Été' ? 'ete' : 'hiver'}`)
    if ((await bascule.getAttribute('aria-pressed')) !== 'true') ecarts.push(`1515 : ${saison} éteint la teinte`)
  }
  await bascule.click()
  await expect(bascule).toHaveAttribute('aria-pressed', 'false', T)
  await ecranStable(page)
  await capture(page, 'ACAL2088-1408-retire')
  expect(ecarts).toEqual([])
})

etape('P75.rejeu-cadrage', ['ACAL2088'], async ({ page, context, suivi }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await carteRefusee(context, suivi)
  await context.addInitScript(() => {
    window.__cartes440 = []
    Object.defineProperty(Object.prototype, '_maxTileCacheSize', {
      configurable: true,
      get() { return undefined },
      set(v) {
        Object.defineProperty(this, '_maxTileCacheSize', { value: v, writable: true, configurable: true, enumerable: true })
        if (typeof this.project === 'function' && typeof this.getContainer === 'function') window.__cartes440.push(this)
      },
    })
  })
  const cal = await calepinageAvec('2088-1422', { version: 2, pin: PIN, zones: [] })
  const ecarts = []
  await ouvrirExpert(page, cal.id)
  await creerParCotes(page, '12,4', '8,6')
  await ecranStable(page)
  const statut = await texteDe(page, '#rp9-status')
  const mesurer = () => page.evaluate(async () => {
    const c = window.__cartes440.filter((m) => m.getContainer()?.isConnected && m.getContainer().id === 'rp9-map').pop()
    if (!c) return null
    const sources = {}
    const pts = []
    for (const id of ['rp9-zones', 'rp9-line', 'rp9-pts', 'rp9-pans']) {
      const src = c.getSource(id)
      const data = src ? await src.getData() : null
      const lire = (x) => { if (Array.isArray(x)) { if (typeof x[0] === 'number') pts.push(c.project(x)); else x.forEach(lire) } }
      const avant = pts.length
      for (const f of data?.features ?? []) lire(f.geometry?.coordinates ?? [])
      sources[id] = pts.length - avant
    }
    if (!pts.length) return { toit: 0, carte: 0, pente: c.getPitch(), sources }
    const xs = pts.map((p) => p.x)
    return { toit: Math.round(Math.max(...xs) - Math.min(...xs)), carte: Math.round(c.getContainer().getBoundingClientRect().width), pente: c.getPitch(), sources }
  })
  const mesure = await mesurer()
  console.log(`[ACAL1422] statut « ${statut} » ; mesure ${J(mesure)} ; étape ${await page.getByTestId('cal-coque').getAttribute('data-etape')}`)
  if (!/Toit créé\s*:\s*12,4\s*×\s*8,6\s*m\./.test(statut)) ecarts.push(`1422 statut : « ${statut} »`)
  if (!mesure) ecarts.push('1422 : largeur du toit non mesurable')
  else {
    if (mesure.toit < 0.4 * mesure.carte) ecarts.push(`1422 : toit ${mesure.toit} px sur carte ${mesure.carte} px (< 40 %)`)
    if (mesure.pente > 1) ecarts.push(`1422 : la vue a quitté le Plan (inclinaison ${mesure.pente})`)
  }
  await page.evaluate(() => window.scrollTo(0, 0))
  await capture(page, 'ACAL2088-1422-cotes')
  await enregistrerAtelier(page, cal.id)
  const guide = await calepinageAvec('2088-1422g', { version: 2, pin: PIN, zones: [] })
  await page.goto(`/calepinage/${guide.id}`)
  await expect.poll(() => page.evaluate(() => Boolean(window.__taqinorRoofBooted)), T).toBe(true)
  await expect(page.locator('#rp9-status')).not.toHaveText(/^Chargement/, T)
  await page.getByTestId('cal-etape-toit').click()
  await ecranStable(page)
  // Le geste de la tâche : un toit TRACÉ à 450 px, quatre coins puis « Terminer le tracé ».
  await page.evaluate(() => new Promise((resolve) => {
    const c = window.__cartes440.filter((m) => m.getContainer()?.isConnected && m.getContainer().id === 'rp9-map').pop()
    c.once('idle', () => resolve())
    c.jumpTo({ zoom: 20, pitch: 0, bearing: 0 })
  }))
  const boite = await page.locator('#rp9-map').boundingBox()
  const cx = boite.x + boite.width / 2
  const cy = boite.y + boite.height / 2
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    await page.mouse.click(cx + sx * 225, cy + sy * 150)
    await rendu(page)
  }
  console.log(`[ACAL1422] Guidé avant fermeture : mesure ${J(await mesurer())}`)
  await page.locator('#rp9-finish').click()
  await ecranStable(page)
  const g = await mesurer()
  console.log(`[ACAL1422] Guidé tracé 450 px puis « Terminer le tracé » : statut « ${await texteDe(page, '#rp9-status')} » ; mesure ${J(g)}`)
  if (!g || g.toit < 0.4 * g.carte || g.pente > 1) ecarts.push(`1422 Guidé : toit ${g?.toit} px sur carte ${g?.carte} px, inclinaison ${g?.pente}`)
  await capture(page, 'ACAL2088-1422-guide')
  expect(ecarts).toEqual([])
})

etape('P75.rejeu-toit-sombre', ['ACAL2088'], async ({ page, context, suivi }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await carteRefusee(context, suivi)
  await page.addInitScript(() => window.localStorage.setItem('taqinor-theme', 'dark'))
  const cal = await calepinageAvec('2088-1828', docSud(12))
  const ecarts = []
  await page.goto(`/calepinage/${cal.id}`)
  await expect.poll(() => page.evaluate(() => Boolean(window.__taqinorRoofBooted)), T).toBe(true)
  await expect(page.locator('#rp9-status')).not.toHaveText(/^Chargement/, T)
  await page.getByTestId('cal-etape-toit').click()
  await page.waitForLoadState('networkidle', T).catch(() => undefined)
  await ecranStable(page)
  const style = async (sel) => page.evaluate((s) => {
    const el = document.querySelector(s)
    if (!el) return null
    const cs = getComputedStyle(el)
    return { fond: cs.backgroundColor, texte: cs.color, rayon: cs.borderTopLeftRadius, flou: cs.backdropFilter }
  }, sel)
  const vu = {
    sombre: await page.evaluate(() => document.documentElement.classList.contains('dark')),
    etapeActive: await style('[data-testid="cal-etape-toit"]'), panneau: await style('[data-testid="cal-panneau-etape"]'),
    bandeau: await style('[data-testid="cal-barre-projet"]'), devis: await style('[data-testid="cal-barre-projet"] button:last-of-type'),
  }
  console.log(`[ACAL1828] ${J(vu)}`)
  await capture(page, 'ACAL2088-1828-toit-sombre')
  await captureMaquette(context, 'ACAL2088-1828-MAQUETTE', 'ToitSombre.dc.html', 1440, 900)
  if (!vu.sombre) ecarts.push('html sans classe dark')
  if (!/226, 181, 74/.test(vu.etapeActive?.fond ?? '')) ecarts.push(`étape active pas or : ${vu.etapeActive?.fond}`)
  if (!/18, 26, 63/.test(vu.panneau?.fond ?? '') || vu.panneau?.rayon !== '20px') ecarts.push(`panneau ${J(vu.panneau)} (attendu #121a3f r20)`)
  if (!/12, 19, 53/.test(vu.bandeau?.fond ?? '') || !/blur/.test(vu.bandeau?.flou ?? '')) ecarts.push(`bandeau ${J(vu.bandeau)}`)
  expect(ecarts).toEqual([])
})
