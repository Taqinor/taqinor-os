// Acceptation en direct — groupe ACAL, lot 73 « devis, lead, électrique » : ACAL2159, ACAL2160, ACAL2175, ACAL2177,
// ACAL2178. Chaque étape joue le parcours que la tâche promet, sur la vraie pile (serveur, tâches de fond, écran bâti).
// Moyens (aucun écran simulé) :
//  • Carte : montage ACAL377 (clé factice servie par `design-context`, imagerie MapTiler refusée 403, déclarée à
//    l'oracle) → l'atelier démarre sur son fond de repli LOCAL.
//  • Météo : le service d'ensoleillement de la pile rejoue une série FIGÉE ; aucune étape ne prouve un chiffre de
//    production, seulement des écrans, des phrases, des états et des égalités.
// Données propres à chaque étape (lead, matériel, calepinage posés au shell Django, préfixe `cloud8-B`), nettoyées.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { test, expect } from '@playwright/test'
import { groupe } from './_oracles.js'
import { py, fermerDjangoApresTout } from './_django.js'
import { RACINE } from './_enregistrement.js'
import { API_DJANGO, assurerSessionPage, lireJson, textePdf } from '../helpers.js'

const etape = groupe('ACAL', process.env.ACAL12_TACHES ? process.env.ACAL12_TACHES.split(',')
  : ['ACAL2159', 'ACAL2160', 'ACAL2175', 'ACAL2177', 'ACAL2178'])
fermerDjangoApresTout()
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
champs = dict(nom='cloud8-B ${tag} ${m}', ville='Casablanca', type_installation='residentiel', raccordement='triphase', facture_hiver=D('3000'))
champs.update(json.loads(${j(lead)}))
lead = Lead.objects.create(company=co, **champs)
def produit(nom, sku, **fiche):
    p = Produit.objects.create(company=co, nom=nom, sku=sku, prix_achat=D('999'), prix_vente=D('1500'), quantite_stock=50)
    FicheTechnique.objects.create(company=co, produit=p, **fiche)
    return p
mod = produit('Module cloud8-B 710 ${m}', 'C8BM-${m}', type_fiche='module', vmp_v=41.5, voc_v=49.6, isc_a=18.4, imp_a=17.1,
    pmax_wc=710.0, temp_coeff_voc_pct_c=-0.27, temp_coeff_pmax_pct_c=-0.35, longueur_mm=2384, largeur_mm=1303)
ond = {}
for cle, kw in (('A', 15.0), ('B', 15.1), ('C', 14.9)):
    ond[cle] = produit('Onduleur réseau cloud8-B %s %skW Triphasé ${m}' % (cle, kw), 'C8BO%s-${m}' % cle, type_fiche='onduleur', ond_n_mppt=2,
        ond_mppt_v_min=150.0, ond_mppt_v_max=800.0, ond_v_max_abs=1000.0, ond_i_max_mppt_a=40.0, ond_ac_kw=kw, ond_phases=3)
lay = json.loads(${j(layout)})
kw = {'roof_layout': lay, 'layout_hash': layout_hash(lay)} if lay else {}
if ${entree ? 'True' : 'False'}:
    kw['resultat'] = {'entree_electrique': {'module_produit': mod.pk, 'onduleur_produit': ond['A'].pk, 'temperature_min_c': -5.0,
        'temperature_max_c': 70.0, 'phases': 3}}
c = Calepinage.objects.create(company=co, lead_id=lead.pk, titre='cloud8-B ${tag} ${m}', **kw)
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
              *[(lambda s=s: Client.objects.filter(nom__startswith='cloud8-B ', nom__endswith=' ' + s).delete()) for s in ${JSON.stringify(ids.map((c) => c.marque))}],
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
    Pose les seules clés VIDES et rend celles à retirer (`retirerMeteo`). */
const poserMeteo = () => py(`from apps.calepinage.models import ParametresCalepinage
co = U.objects.get(username='demo_admin').company
p = ParametresCalepinage.objects.filter(company=co).first() or ParametresCalepinage.objects.create(company=co)
sim = dict(p.simulation or {})
for cle, val in (('mode_meteo', 'pluriannuel'), ('fenetre_annees', '2020-2020')):
    if not (sim.get(cle) or {}).get('valeur'):
        sim[cle] = {'valeur': val, 'source': 'societe', 'reference': 'cloud8-B'}
p.simulation = sim
p.save(update_fields=['simulation'])
sortie(1)`)
const retirerMeteo = () => py(`from apps.calepinage.models import ParametresCalepinage
for p in ParametresCalepinage.objects.filter(company=U.objects.get(username='demo_admin').company):
    p.simulation = {k: v for k, v in (p.simulation or {}).items() if not (isinstance(v, dict) and v.get('reference') == 'cloud8-B')}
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

etape('L73.2159-CHAMP-AU-SOL', ['ACAL2159'], async ({ page, context, suivi }) => {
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
    await capturer(page, 'ACAL2159-devis')
    const ecran = await page.locator('body').innerText()
    const pdf = await telechargerProposition(page, devisId)
    console.log(`[cloud8-B] ${s.reference} : ${JSON.stringify({ toiture: s.toiture, horaire: s.horaire })}`)
    console.log(`[cloud8-B] PDF lu (${pdf.length} caractères) : ${pdf}`)
    expect(ecran, 'écran du devis sans angle supposé').not.toMatch(ANGLE_SUPPOSE)
    expect(pdf, 'PDF du devis sans angle supposé').not.toMatch(ANGLE_SUPPOSE)
    expect(pdf, 'PDF : jamais les 20° supposés').not.toMatch(/\b20\s?°/)
    // La toiture rangée au devis : ni 20°, ni phrase « Toit plat sans tables posées ».
    expect(s.toiture?.inclinaison_deg ?? null, 'toiture : aucune inclinaison supposée').toBeNull()
    expect(s.suppositions, 'toiture : aucune supposition').toBeNull()
    // L'étude horaire rangée au devis : l'inclinaison SAISIE du champ (25°), jamais une supposée.
    expect(s.horaire, 'étude horaire : l’inclinaison saisie du champ au sol, jamais une supposée').toEqual(
      expect.objectContaining({ inclinaison_deg: 25, inclinaison_source: expect.not.stringMatching(/suppos/) }))
  } finally { await retirerMeteo(); await quitter(page); await nettoyer(c) }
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

etape('L73.2160-DEVIS', ['ACAL2160'], async ({ page, context, suivi }) => {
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
    await capturer(page, 'ACAL2160-refus-devis', refus)
    // Le renvoi, SUIVI : le champ est là, rempli puis enregistré ; le refus ne revient pas.
    const p = await suivreVersTerrain(page)
    await expect(p).toHaveValue('')
    await capturer(page, 'ACAL2160-renvoi-suivi', p)
    await p.fill('710')
    await page.getByTestId('cal-terrain-calculer').click()
    await expect(page.getByTestId('cal-terrain-modules')).toHaveText(/\d/, T)
    await page.getByTestId('cal-terrain-enregistrer').click()
    await expect.poll(async () => (await lireLayout(page, c.id)).poseSurfaces?.[0]?.moduleWc, { timeout: 120_000, message: 'puissance enregistrée' }).toBe(710)
  } finally { await quitter(page); await nettoyer(c) }
})

etape('L73.2160-OPTIMISER', ['ACAL2160'], async ({ page, context, suivi }) => {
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
    console.log(`[cloud8-B] panneau Optimiser : ${plat(await panneau.innerText())}`)
    await capturer(page, 'ACAL2160-optimiser-balayage', panneau.getByTestId('acal469-appliquer').or(panneau.getByTestId('acal469-refus')).first())
    await panneau.getByTestId('acal469-appliquer').click()
    const message = page.getByTestId('acal469-message')
    await expect(message, 'l’optimum n’est pas appliqué, le champ manquant est nommé').toContainText(PUISSANCE)
    await expect(message, 'le refus nomme l’étape et l’onglet').toContainText('étape Toit, onglet « Terrain »')
    await expect(message, 'le refus nomme le mode').toContainText('« Expert »')
    await capturer(page, 'ACAL2160-refus-optimiser', message)
    const p = await suivreVersTerrain(page)
    await expect(p).toHaveValue('')
    await capturer(page, 'ACAL2160-optimiser-renvoi-suivi', p)
  } finally { await retirerMeteo(); await quitter(page); await nettoyer(c) }
})

etape('L73.2160-OPTIMISER-EXPERT', ['ACAL2160'], async ({ page, context, suivi }) => {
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
    await capturer(page, 'ACAL2160-refus-optimiser-expert', message)
    await expect(message, 'le refus nomme le mode').toContainText('Expert')
  } finally { await retirerMeteo(); await quitter(page); await nettoyer(c) }
})

// ═════════════════════════════ ACAL2175 ═════════════════════════════
async function conceptionDuLead({ page }, taille, nom) {
  // Facture basse : la taille tirée de la facture serait de quelques panneaux ; seule la pose peut en donner 408.
  const c = await monter('ACAL2175', null, { entree: false, lead: { facture_hiver: '300' } })
  try {
    const surface = champ({ label: 'Champ', moduleWc: 550, engine: { modules: 408 } })
    const vide = await lireJson(await page.request.get(`${CAL}/calepinages/${c.id}/layout/`, T), 'document vide')
    const r = await page.request.post(`${CAL}/calepinages/${c.id}/layout/`, {
      ...T, headers: { 'If-Match': `"${vide.empreinte_document ?? ''}"` }, data: { roof_layout: docSol(surface) },
    })
    expect(r.status(), `pose enregistrée (${(await r.text()).slice(0, 300)})`).toBeLessThan(300)
    await attendreConception(c.lead)
    await page.setViewportSize(taille)
    await page.goto(`/crm/leads/${c.lead}`)
    const carte = page.getByTestId('carte-conception').locator('visible=true').first()
    await expect(carte, 'carte « Conception » du lead').toBeVisible(T)
    await expect(carte, 'la conception porte les panneaux posés').toContainText(/408\s+panneaux/, T)
    await expect(carte, 'et le dit').toContainText('Taille reprise de la pose du calepinage : 408 panneaux.')
    expect(await carte.innerText(), 'jamais la taille tirée de la facture').not.toMatch(/(^|\D)3\s+panneaux/)
    await capturer(page, nom, carte)
    await page.reload()
    await expect(page.getByTestId('carte-conception').locator('visible=true').first(), 'relu après rechargement').toContainText(/408\s+panneaux/, T)
  } finally { await quitter(page); await nettoyer(c) }
}
etape('L73.2175-BUREAU', ['ACAL2175'], (o) => conceptionDuLead(o, BUREAU, 'ACAL2175-bureau'))
etape('L73.2175-TEL', ['ACAL2175'], (o) => conceptionDuLead(o, TEL, 'ACAL2175-telephone'))

// ═════════════════════════════ ACAL2177 ═════════════════════════════
async function ouvrirElectrique(page, id) {
  await ouvrirAtelier(page, id)
  await page.getByTestId('cal-etape-electrique').click()
  await deplierTiroir(page)
  await expect(page.getByTestId('cal-elec-onduleur')).toBeVisible(T)
}
async function appliquerUnOnduleur({ page, context, suivi }, taille, nom) {
  const c = await monter('ACAL2177', docSol(), { versionDHier: true })
  try {
    await carteRefusee(context, suivi)
    await page.setViewportSize(taille)
    await ouvrirElectrique(page, c.id)
    const carte = page.getByTestId('cal-elec-onduleur')
    await expect(carte.locator('.cel-choix-nom')).toHaveText(c.onduleurs.A.nom, T)
    const etat = page.getByTestId('cal-etat-enregistrement')
    await expect(etat, 'avant : enregistré la VEILLE').toContainText(/Enregistré le \d\d\/\d\d à \d\d:\d\d/, T)
    const avant = plat(await etat.innerText())
    const lien = carte.getByRole('button', { name: 'Comparer avec 2 autres onduleurs' })
    await expect(lien, 'la comparaison propose 2 autres onduleurs').toBeVisible({ timeout: 240_000 })
    await lien.click()
    const voulu = c.onduleurs.B
    const poste = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes(`/calepinages/${c.id}/entree-electrique/`), T)
    await carte.getByTestId(`acal617-appliquer-${voulu.id}`).click()
    expect((await poste).status(), 'choix enregistré par le serveur').toBeLessThan(300)
    await expect(page.getByText('Onduleur enregistré').first(), 'l’écran annonce l’enregistrement').toBeVisible(T)
    await expect(etat, 'l’heure d’en-tête change').toContainText(/Enregistré à \d\d:\d\d/, T)
    const apres = plat(await etat.innerText())
    expect(apres, `en-tête avant « ${avant} », après « ${apres} »`).not.toBe(avant)
    await expect(carte.locator('.cel-choix-nom')).toHaveText(voulu.nom, T)
    await capturer(page, nom)
    await expect(page.getByText('Onduleur enregistré')).toHaveCount(0, T) // au téléphone l'annonce couvre l'en-tête quelques secondes
    await capturer(page, `${nom}-heure`)
    await page.reload()
    await attendreAtelier(page)
    await page.getByTestId('cal-etape-electrique').click()
    await deplierTiroir(page)
    await expect(page.getByTestId('cal-elec-onduleur').locator('.cel-choix-nom'), 'relu après rechargement').toHaveText(voulu.nom, T)
    await expect(page.getByTestId('cal-etat-enregistrement')).toContainText(apres.match(/\d\d:\d\d/)[0], T)
  } finally { await quitter(page); await nettoyer(c) }
}
etape('L73.2177-BUREAU', ['ACAL2177'], (o) => appliquerUnOnduleur(o, BUREAU, 'ACAL2177-bureau'))
etape('L73.2177-TEL', ['ACAL2177'], (o) => appliquerUnOnduleur(o, TEL, 'ACAL2177-telephone'))

// ═════════════════════════════ ACAL2178 ═════════════════════════════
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

etape('L73.2178-GARDER-DEVIS', ['ACAL2178'], async (o) => {
  const { page } = o
  const c = await monter('ACAL2178D', docSol())
  try {
    const e = await creerEcart(o, c)
    await capturer(page, 'ACAL2178-question', e.question)
    await choisir(page, c.id, e, /garder le devis/)
    await ouvrirElectrique(page, c.id)
    await expect(page.getByTestId('cal-elec-onduleur').locator('.cel-choix-nom'), 'l’atelier juge et nomme l’onduleur du devis').toHaveText(c.onduleurs.A.nom, T)
    await capturer(page, 'ACAL2178-garde-devis')
    await plusAucuneQuestion(page, c.id)
    const fin = await onduleursDuDevis(c.lead)
    expect(fin.devis.map((d) => d.id), 'un seul devis reste').toEqual([e.devisId])
    expect(fin.devis[0].onduleurs).toEqual([c.onduleurs.A.id])
  } finally { await retirerMeteo(); await quitter(page); await nettoyer(c) }
})

etape('L73.2178-GARDER-CALEPINAGE', ['ACAL2178'], async (o) => {
  const { page } = o
  const c = await monter('ACAL2178C', docSol())
  try {
    const e = await creerEcart(o, c)
    await choisir(page, c.id, e, /mettre à jour le devis/)
    const apercu = page.getByTestId('cal-devis-resync-apercu')
    await expect(apercu, 'l’aperçu dit ce qui change avant d’écrire').toBeVisible(T)
    await expect(apercu).toContainText(c.onduleurs.B.nom)
    await capturer(page, 'ACAL2178-apercu-calepinage', apercu)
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
    await capturer(page, 'ACAL2178-devis-mis-a-jour')
  } finally { await retirerMeteo(); await quitter(page); await nettoyer(c) }
})

etape('L73.2178-OUVERTURE', ['ACAL2178'], async (o) => {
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
    await capturer(page, 'ACAL2178-ouverture', dit.first())
    // Puis l'état POSÉ (recalcul de l'onduleur fini, sa puissance dite dans la barre), en rouvrant l'atelier.
    const barreProjet = page.getByTestId('cal-barre-projet')
    await expect(async () => {
      await ouvrirElectrique(page, c.id)
      await expect(barreProjet).toContainText('1 onduleur 15,1 kW', { timeout: 30_000 })
    }, 'le recalcul de l’onduleur finit').toPass({ timeout: 480_000 })
    await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {})
    const barre = plat(await barreProjet.innerText())
    console.log(`[cloud8-B] barre à l'ouverture : ${barre}`)
    await capturer(page, 'ACAL2178-ouverture-barre')
    await expect(barreProjet, 'devis et calepinage diffèrent : la barre ne dit pas « Devis à jour »').not.toContainText('Devis à jour', { timeout: 30_000 })
  } finally { await retirerMeteo(); await quitter(page); await nettoyer(c) }
})
