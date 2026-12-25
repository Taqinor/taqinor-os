// Acceptation en direct — groupe ACAL, preuve P81 (lane L, cloud8) : ACAL2146, ACAL2164, ACAL2035, ACAL1917,
// ACAL1641, ACAL2165, ACAL2088, ACAL1312, ACAL1835. Parcours repris des lots 15, 17 et 18 (copiés : ces fichiers ne
// sont pas modifiés), complétés des clauses qu'ils ne jouaient pas. Données propres préfixées « cloud8-L ».
// Aucune attente à durée fixe : `stable` attend que le texte de l'écran ne change plus pendant 60 images.
//
// Clauses « fini quand » par tâche : assertion (étape) ou raison pour laquelle elle n'est pas jouable.
//  ACAL1917  deux cartes (panneaux, kWc, %) à l'ouverture, après le choix, après rechargement : 1917-cartes.
//            Calepinage 2049 absent de la base : dossier équivalent (plat 12 × 8, 710 W).
//  ACAL2146  envoyé intact, version 2 brouillon, annonce avant le geste, nom et ouverture : 2146-ecran ;
//            variante (par la route, aucun bouton d'écran) : 2146-variante ; publication : 2146-assistant ;
//            version suivante : 2146-version3 ; devis signé refusé : fin de 2146-ecran.
//  ACAL2164  date de carte lue entière : 2164-liste ; un seul anneau sur Largeur : 2164-releve ;
//            « Terminer le tracé » hors du zoom : 2164-trace-* ; colonne « Règle appliquée » : 2164-fixation ;
//            accords au singulier : 2164-accords ; kWc selon la règle ERP : 2164-kwc. Bureau, téléphone, clair, sombre.
//  ACAL2035  PDF généré et lu, l'autre chiffre et la raison, cas égal à un seul chiffre, clic « Réviser le devis »,
//            envoyé identique, relecture : 2035-rapport. Lead 1742 absent : données propres. L'enregistrement
//            ACAL1956 / ACAL1755 est écrit par `_enregistrement.js`.
//  ACAL1641  info-bulle « chaîne N » / « non raccordé » au survol, deux passages : 1641-survol-*.
//            Calepinage 1936 absent : dossier équivalent.
//  ACAL2165  majuscule : 1641-survol-* ; cadrage téléphone : 2165-montrer ; nombre posé Est-Ouest :
//            2165-estouest ; « Effacer les obstacles de ce pan » : 2165-obstacles.
//  ACAL2088  rejeux 549 / 1504 / 554 / 574 : 2088-retraits et -report ; 1408 / 1515 : -soleil ; 1422 : -cadrage ;
//            1828 : -toit-sombre. « La page publique garde ses couleurs » : non jouable, apps/web n'est pas servi.
//  ACAL1312  1180 × 820 : rail d'icônes, panneau 344 à droite, poignée, bouton 56 / 15 / 16, 1440 × 900 :
//            1312-tablette. « @media dans une seule feuille » : lecture de fichiers, pas un geste d'écran.
//            « Jugée FIDÈLE » : jugement d'un relecteur sur les captures, non asserté.
//  ACAL1835  écarts mesurés contre Tablette.dc.html : 1312-tablette. WebKit indisponible (Chromium tactile) ;
//            la planche v1 | v2 | réel et le jugement d'un relecteur neuf ne sont pas jouables ici.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { test, expect } from '@playwright/test'
import { groupe } from './_oracles.js'
import { py, fermerDjangoApresTout } from './_django.js'
import { RACINE } from './_enregistrement.js'
import { API_DJANGO, assurerSessionPage, lireJson, sondeCarte, textePdf, uniq } from '../helpers.js'
import { poserBanc } from '../calepinage-maquettes.banc.js'

const etape = groupe('ACAL', ['ACAL2146', 'ACAL1917', 'ACAL2164', 'ACAL2165', 'ACAL1641', 'ACAL2035', 'ACAL1956', 'ACAL1755',
  'ACAL2088', 'ACAL1312', 'ACAL1835'])
fermerDjangoApresTout()

/** La donnée d'essai d'ACAL2164 déjà en base (jamais archivée ni supprimée par ce fichier). */
const MODULE_G = 'cloud8-G Module 720'
let tours = 0
/** Attente sur un ÉTAT : le texte de la page (et la caméra, si sondée) immobile pendant `images` images. */
const stable = async (p, images = 60) => {
  tours += 1
  await p.waitForFunction(([tour, n]) => {
    const w = window
    const c = w.__carteAtelier
    const s = `${document.body.textContent}|${c?.isMoving?.() ? Math.random() : ''}`
    if (w.__p81t !== tour || w.__p81s !== s) { w.__p81t = tour; w.__p81s = s; w.__p81n = 0 } else w.__p81n += 1
    return w.__p81n >= n
  }, [`${tours}`, images], { polling: 'raf', timeout: 240_000 })
}

test.describe('devis et cartes (reprise du lot 15)', () => {
// Acceptation en direct — groupe ACAL, quinzième lot : preuves à l'écran de tâches construites au lot 69.
//  • ACAL2150 : un écart devis arrondi à 0,0 % ne porte aucune mention d'écart ;
//  • ACAL2163 / ACAL1917 : les deux cartes chiffrées de l'étape Panneaux à l'ouverture et au rechargement ;
//  • ACAL2146 : « Mettre à jour » un devis envoyé crée une version 2, l'envoyé ne bouge pas ;
//  • ACAL2152 : aucun mot d'insistance en majuscules dans les textes servis.
// Données propres (préfixe « cloud8-L »). PVGIS est bouchonné côté serveur : on n'asserte que des écrans, des phrases,
// des états et des égalités entre écrans. Les réglages météo de la société sont posés s'ils manquent et laissés.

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
  // La carte se redessine après sa lecture : on reprend le défilement sur l'élément courant.
  if (cible) await expect(async () => cible.scrollIntoViewIfNeeded({ timeout: 2000 })).toPass({ timeout: 60_000 })
  await page.screenshot({ path: join(DOSSIER, `P81-${nom}.png`) })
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
const docPlat = () => ({
  version: 2, pin: PIN, modules: [{ id: 'm1', pmaxWc: 710 }], activeAreaId: 'z1',
  zones: [{ id: 'z1', label: 'Toit plat', roofType: 'flat', vertices: PLAT }],
})
const docPentu = () => ({
  version: 2, pin: PIN, modules: [{ id: 'm1', pmaxWc: 710 }], activeAreaId: 'z1',
  zones: [{ id: 'z1', label: 'Pan sud', roofType: 'pitched', pitchDeg: 15, facingAzimuthDeg: 180, facingManual: true, vertices: PAN_A }],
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
lead = Lead.objects.create(company=co, nom='cloud8-L ${tag} ${m}', ville='Casablanca', type_installation='residentiel',
    raccordement='triphase', facture_hiver=D('3000'), facture_ete=D('2400'), ete_differente=True, telephone='0600000000')
lay = json.loads(${J(J(layout))})
c = Calepinage.objects.create(company=co, lead_id=lead.pk, titre='cloud8-L ${tag} ${m}', roof_layout=lay, layout_hash=layout_hash(lay))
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
        sim[cle] = {'valeur': val, 'source': 'societe', 'reference': 'cloud8-L'}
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
    await expect.poll(async () => (await request.get(`${CAL}/calepinages/${id}/resultat/`, T)).status(), { timeout: 60_000, intervals: [5000] }).toBe(200)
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


// ──────────────────────── ACAL2163 / ACAL1917 ───────────────────────
const carteFacture = (page) => page.getByTestId('cal-panneaux-option-facture')
const carteMax = (page) => page.getByTestId('cal-panneaux-option-max')

async function ouvrirPanneaux(page, id) {
  await ouvrir(page, id)
  await page.getByTestId('cal-etape-panneaux').click()
  await expect(carteMax(page)).toBeVisible(T)
}

/** Les trois chiffres des deux cartes, attendus puis relus. */
async function deuxCartes(page, moment, ecarts = null) {
  for (const [nom, c] of [['facture', carteFacture(page)], ['max', carteMax(page)]]) {
    try {
      await expect(c, `${moment} : carte ${nom}, panneaux, kWc et % de la consommation`)
        // Les trois valeurs sont exigées ; leur ordre dans la carte n'est pas une promesse de la tâche (la base du lot 75 écrit le % d'abord).
        .toContainText(/^(?=[\s\S]*\d+ panneaux)(?=[\s\S]*\d+,\d+ kWc)(?=[\s\S]*≈\s*\d+\s*%\s*de la consommation)/, { timeout: 240_000 })
    } catch (e) {
      if (!ecarts) throw e
      const bandeau = aplat(await page.locator('body').innerText()).match(/calcul en cours|aucune simulation à jour|non calculée[^.]*/i)?.[0] ?? null
      ecarts.push(`${moment} : carte ${nom} sans part après 240 s « ${aplat(await c.innerText())} » (écran : ${bandeau})`)
    }
  }
  const lire = async (c) => {
    const texte = aplat(await c.innerText())
    const [n, kwc, part] = [/(\d+) panneaux/, /(\d+(?:\s\d{3})*,\d+) kWc/, /≈\s*(\d+)\s*%\s*de la consommation/].map((m) => texte.match(m)?.[1])
    return n && kwc && part ? [Number(n), kwc, Number(part)] : null
  }
  const v = { facture: await lire(carteFacture(page)), max: await lire(carteMax(page)) }
  console.log(`[cartes] ${moment} : ${J(v)} | « ${aplat(await carteFacture(page).innerText())} » | « ${aplat(await carteMax(page).innerText())} »`)
  return v
}

/** « Retirer un panneau » vit dans le repli « Personnaliser la disposition ». */
async function retirer(page, n) {
  const repli = page.getByTestId('cal-panneaux-disposition')
  if (!(await repli.evaluate((e) => e.open))) await repli.locator('summary').first().click()
  for (let i = 0; i < n; i += 1) await page.getByTestId('cal-panneaux-retirer-un').click()
}

async function enregistrer(page, id) {
  const bouton = page.getByTestId('cal-enregistrer-calepinage').getByRole('button', { name: /Enregistrer le calepinage/ })
  await expect(bouton).toBeEnabled({ timeout: 60_000 })
  const ecrit = page.waitForResponse((x) => x.request().method() !== 'GET'
    && new URL(x.url()).pathname.endsWith(`/calepinages/${id}/layout/`), T)
  await bouton.click()
  const r = await ecrit
  expect(r.status()).toBeLessThan(300)
  await expect(page.getByTestId('cal-barre-projet').getByText(/Enregistré à \d{1,2}[:h]\d{2}/)).toBeVisible({ timeout: 60_000 })
}

/** La simulation du document enregistré est à jour (celle que l'écran a lancée, à défaut relancée par sa route). */
async function attendreSimulation(request, id) {
  const aJour = async () => {
    const r = await resultat(request, id)
    return r.simule === true && r.simulation_perimee === false
  }
  try {
    await expect.poll(aJour, { timeout: 90_000, intervals: [3000] }).toBe(true)
  } catch {
    console.log(`[cartes] ${id} : simulation non relancée seule, lancée par la route`)
    await simuler(request, id)
  }
}

etape('P81.ACAL1917-cartes', ['ACAL1917'], async ({ page, context, suivi }) => {
  await carteRefusee(context, suivi)
  const cal = await calepinageAvec('1917', docPlat())
  const ecarts = []
  const comparer = (quoi, vu, attendu) => { if (J(vu) !== J(attendu)) ecarts.push(`${quoi} : attendu ${J(attendu)}, vu ${J(vu)}`) }
  try {
    await designerMateriel(cal.id)
    await poserReglages()
    // Le document vierge de pose : l'atelier le pose, on enregistre une première fois.
    await ouvrirPanneaux(page, cal.id)
    await expect(carteFacture(page)).toContainText(/panneaux/, { timeout: 240_000 })
    await carteFacture(page).click()
    await enregistrer(page, cal.id)
    await attendreSimulation(page.request, cal.id)
    await ouvrirPanneaux(page, cal.id)
    const ouverture = await deuxCartes(page, 'ouverture')
    await capturer(page, 'ACAL1917-ouverture', carteMax(page))

    await carteMax(page).click()
    await expect(carteMax(page)).toHaveAttribute('aria-pressed', 'true')
    const choisi = await deuxCartes(page, '« Le plus » choisi')
    expect(choisi.max[0], 'la pose « Le plus » a une autre taille que la cible').not.toBe(choisi.facture[0])
    await enregistrer(page, cal.id)
    await attendreSimulation(page.request, cal.id)
    await page.reload()
    await ouvrirPanneaux(page, cal.id)
    const rechargeMax = await deuxCartes(page, 'rechargé après « Le plus »', ecarts)
    await capturer(page, 'ACAL1917-recharge-le-plus', carteMax(page))
    comparer('rechargé « Le plus » : carte max', rechargeMax.max, choisi.max)
    comparer('rechargé « Le plus » : carte facture', rechargeMax.facture?.slice(0, 2), ouverture.facture.slice(0, 2))

    await carteFacture(page).click()
    await expect(carteFacture(page)).toHaveAttribute('aria-pressed', 'true')
    await enregistrer(page, cal.id)
    await attendreSimulation(page.request, cal.id)
    await page.reload()
    await ouvrirPanneaux(page, cal.id)
    const rechargeFacture = await deuxCartes(page, 'rechargé après « Couvrir »', ecarts)
    await capturer(page, 'ACAL1917-recharge-facture', carteMax(page))
    comparer('rechargé « Couvrir » : carte facture', rechargeFacture.facture?.slice(0, 2), ouverture.facture.slice(0, 2))
    comparer('rechargé « Couvrir » : carte max', rechargeFacture.max?.slice(0, 2), choisi.max.slice(0, 2))
    for (const v of [ouverture, choisi, rechargeMax, rechargeFacture]) {
      for (const [n, kwc] of [v.facture, v.max].filter(Boolean)) expect(Number(kwc.replace(',', '.')) / n).toBeGreaterThan(0.4)
    }
    expect(ecarts).toEqual([])
  } finally {
    await nettoyer(page, cal)
  }
})


// ───────────────────────────── ACAL2146 ─────────────────────────────
/** Devis généré par l'écran puis ENVOYÉ par la vraie route (lien client). */
async function devisEnvoye(page, cal, suivi) {
  await ouvrir(page, cal.id)
  const id = await genererDevis(page, cal, suivi)
  const csrf = (await page.context().cookies()).find((c) => c.name === 'csrftoken')?.value
  const r = await page.request.post(`${API_DJANGO}/ventes/devis/${id}/share-link/`, { ...T, headers: csrf ? { 'X-CSRFToken': csrf } : {}, data: { envoi: true } })
  expect(r.status(), `share-link → ${(await r.text()).slice(0, 300)}`).toBeLessThan(300)
  expect((await devisEnBase(id)).statut).toBe('envoye')
  return id
}

/** Change la conception (une carte de taille à l'étape Panneaux, moins deux panneaux) et enregistre. */
async function modifierPose(page, id, retraits) {
  await ouvrirPanneaux(page, id)
  await expect(carteFacture(page)).toContainText(/panneaux/, { timeout: 240_000 })
  await carteFacture(page).click()
  await retirer(page, retraits)
  await enregistrer(page, id)
  await attendreSimulation(page.request, id)
}

async function apercuDeMiseAJour(page, id) {
  await ouvrir(page, id)
  await page.getByTestId('cal-etape-documents').click()
  const bouton = page.getByTestId('cal-resynchroniser-devis').first()
  await expect(bouton).toBeEnabled({ timeout: 180_000 })
  await bouton.click()
  const apercu = page.getByTestId('cal-devis-resync-apercu')
  await expect(apercu).toBeVisible(T)
  return apercu
}

etape('P81.ACAL2146-ecran', ['ACAL2146'], async ({ page, context, suivi }) => {
  await carteRefusee(context, suivi)
  const cal = await calepinageAvec('2146', docPentu())
  const ecarts = []
  try {
    await designerMateriel(cal.id)
    await poserReglages()
    await ouvrirPanneaux(page, cal.id)
    await expect(carteFacture(page)).toContainText(/panneaux/, { timeout: 240_000 })
    await carteFacture(page).click()
    await enregistrer(page, cal.id)
    await attendreSimulation(page.request, cal.id)
    const v1 = await devisEnvoye(page, cal, suivi)
    const avant = await devisEnBase(v1)
    await modifierPose(page, cal.id, 2)

    // Annonce AVANT le geste : rien n'est écrit tant qu'on n'a pas confirmé.
    const apercu = await apercuDeMiseAJour(page, cal.id)
    await expect(apercu).toContainText('Ce devis a déjà été envoyé : la mise à jour crée une version 2, le devis envoyé ne change pas.')
    const confirmer = page.getByTestId('cal-devis-resync-confirmer')
    await expect(confirmer).toHaveText('Créer la version 2')
    await capturer(page, 'ACAL2146-annonce', confirmer)
    console.log(`[2146] aperçu : « ${aplat(await apercu.innerText())} »`)
    expect(await devisEnBase(v1), 'l’aperçu n’écrit rien').toEqual(avant)
    const annonce = aplat(await apercu.innerText())
    const brut = await apercu.innerText()
    const apPub = await lireJson(await page.request.get(`${CAL}/calepinages/${cal.id}/publier-devis/apercu/`, T), 'apercu publication')
    const apSync = await lireJson(await page.request.get(`${CAL}/calepinages/${cal.id}/apercu-resync/`, T), 'apercu resynchronisation')
    console.log(`[2146 deux aperçus] publication (assistant) nouveau_total_ttc=${apPub.nouveau_total_ttc} ; resynchronisation (écran) totaux=${J(apSync.totaux)} changements=${J(apSync.changements)}`)
    expect(await devisEnBase(v1), 'aucun aperçu n’écrit').toEqual(avant)
    const ttcAnnonce = annonce.match(/Total TTC : [\d ,]+MAD → ([\d ]+,\d{2}) MAD/)?.[1]
    await confirmer.click()

    const lien = page.getByTestId('cal-devis-version-creee')
    await expect(lien).toBeVisible({ timeout: 300_000 })
    await expect(lien).toContainText('Ouvrir la version 2')
    const libelle = aplat(await lien.innerText())
    await capturer(page, 'ACAL2146-version-creee', lien)
    const v2 = Number((await lien.getAttribute('href')).match(/(\d+)$/)[1])
    const [apres, nouvelle] = [await devisEnBase(v1), await devisEnBase(v2)]
    console.log(`[2146] ${libelle} ; v1 ${J([apres.ref, apres.statut, apres.ttc])} ; v2 ${J([nouvelle.ref, nouvelle.statut, nouvelle.version, nouvelle.ttc])}`)
    expect(apres, 'le devis envoyé ne bouge pas (statut, lignes, total)').toEqual(avant)
    expect(nouvelle.statut).toBe('brouillon')
    expect(nouvelle.version).toBe(2)
    expect(libelle).toContain(nouvelle.ref)
    expect(nouvelle.lignes, 'la version 2 porte la mise à jour').not.toEqual(avant.lignes)
    console.log(`[2146 lignes] total annoncé ${ttcAnnonce} ; v2 ${nouvelle.ttc} ; lignes v1 ${J(avant.lignes)} ; lignes v2 ${J(nouvelle.lignes)}`)
    if (Number(ttcAnnonce?.replace(/ /g, '').replace(',', '.')) !== Number(nouvelle.ttc)) ecarts.push(`total TTC annoncé ${ttcAnnonce} ≠ total de la version 2 créée ${nouvelle.ttc}`)
    for (const m of brut.matchAll(/^(.*?)\s*:\s*quantité (\d+(?:,\d+)?) → (\d+(?:,\d+)?)/gm)) {
      const mot = aplat(m[1]).split(' · ')[0].trim()
      const ligne = nouvelle.lignes.find((l) => aplat(l[0]).includes(mot))
      console.log(`[2146 ligne annoncée] « ${mot} » ${m[2]} → ${m[3]} ; v2 ${J(ligne)}`)
      if (ligne && Number(ligne[1]) !== Number(m[3].replace(',', '.'))) ecarts.push(`ligne « ${mot} » annoncée en quantité ${m[3]}, créée en quantité ${ligne[1]}`)
    }
    const suit = await py(`from apps.calepinage.models import Calepinage
sortie(Calepinage.objects.get(pk=${Number(cal.id)}).devis_id)`)
    expect(suit, 'le calepinage suit la version 2').toBe(v2)

    // « … puis l'ouvre ».
    await lien.click()
    await expect(page).toHaveURL(new RegExp(`/ventes/devis/${v2}$`), T)
    await expect(page.getByText(nouvelle.ref).first()).toBeVisible(T)
    await page.waitForLoadState('networkidle').catch(() => {})
    await capturer(page, 'ACAL2146-ouverture-v2')
    // Persistance : rouvrir Documents, le devis lié est la version 2.
    await ouvrir(page, cal.id)
    await page.getByTestId('cal-etape-documents').click()
    await expect(page.getByTestId('cal-bouton-devis').first()).toContainText(nouvelle.ref, T)

    // Devis signé : refusé (statut posé en préparation de donnée).
    await modifierPose(page, cal.id, 4)
    await py(`from apps.ventes.models import Devis
Devis.objects.filter(pk=${v2}).update(statut='accepte')
sortie(1)`)
    const signe = await devisEnBase(v2)
    await ouvrir(page, cal.id)
    await page.getByTestId('cal-etape-documents').click()
    const carte = page.getByTestId('cal-bouton-devis').first()
    await expect(carte).toContainText(/signé|accepté/i, T)
    await capturer(page, 'ACAL2146-signe', carte)
    console.log(`[2146 signé] « ${aplat(await carte.innerText())} » ; resync offert : ${await page.getByTestId('cal-resynchroniser-devis').count()}`)
    const csrf = (await page.context().cookies()).find((c) => c.name === 'csrftoken')?.value
    const r = await page.request.post(`${CAL}/calepinages/${cal.id}/publier-devis/`, { ...T, headers: csrf ? { 'X-CSRFToken': csrf } : {}, data: { devis: v2, ancien_total_ttc: signe.ttc, nouveau_total_ttc: signe.ttc } })
    const s = await page.request.post(`${CAL}/calepinages/${cal.id}/sync-devis/`, { ...T, headers: csrf ? { 'X-CSRFToken': csrf } : {}, data: {} })
    console.log(`[2146 signé] sync-devis → ${s.status()} ${(await s.text()).slice(0, 300)}`)
    expect(s.status()).toBe(409)
    console.log(`[2146 signé] publier-devis → ${r.status()} ${(await r.text()).slice(0, 300)}`)
    expect(r.status()).toBeGreaterThanOrEqual(400)
    expect(await devisEnBase(v2), 'le devis signé ne bouge pas').toEqual(signe)
    expect(ecarts).toEqual([])
  } finally {
    await nettoyer(page, cal)
  }
})

const clesContrat = () => Object.keys(JSON.parse(readFileSync(join(RACINE, 'backend/django_core/apps/calepinage/contract_samples/calepinage_publication.json'), 'utf8')).sync_devis.exemple_version_creee.version_creee).sort()

// Devis envoyé porté par une VARIANTE : la version 2, la variante la suit, le calepinage garde le sien.
// Aucun bouton d'écran ne met à jour le devis d'une variante : le geste est joué par la route (`devis`).
etape('P81.ACAL2146-variante', ['ACAL2146'], async ({ page, context, suivi }) => {
  await carteRefusee(context, suivi)
  const cal = await calepinageAvec('2146var', docPentu())
  try {
    await designerMateriel(cal.id)
    await poserReglages()
    await ouvrirPanneaux(page, cal.id)
    await expect(carteFacture(page)).toContainText(/panneaux/, { timeout: 240_000 })
    await carteFacture(page).click()
    await enregistrer(page, cal.id)
    await attendreSimulation(page.request, cal.id)
    const v1 = await devisEnvoye(page, cal, suivi)
    const avant = await devisEnBase(v1)
    // Donnée : le calepinage reçoit un second devis à lui ; le devis envoyé passe sur une variante.
    await py(`from apps.calepinage.models import Calepinage
Calepinage.objects.filter(pk=${Number(cal.id)}).update(devis=None)
sortie(1)`)
    await ouvrir(page, cal.id)
    const propre = await genererDevis(page, cal, suivi)
    await modifierPose(page, cal.id, 2)
    const variante = await py(`from apps.calepinage.models import Calepinage, CalepinageVariante
c = Calepinage.objects.get(pk=${Number(cal.id)})
sortie(CalepinageVariante.objects.create(company=c.company, calepinage=c, nom='Variante B cloud8-L', roof_layout=c.roof_layout, devis_id=${Number(v1)}).pk)`)
    const ap = await lireJson(await page.request.get(`${CAL}/calepinages/${cal.id}/apercu-resync/?devis=${v1}`, T), 'apercu variante')
    console.log(`[2146 variante] aperçu : version_creee=${J(ap.version_creee)} totaux=${J(ap.totaux)}`)
    expect(ap.version_creee?.version, 'la version 2 est annoncée avant le geste').toBe(2)
    expect(await devisEnBase(v1)).toEqual(avant)
    const csrf = (await page.context().cookies()).find((c) => c.name === 'csrftoken')?.value
    const r = await page.request.post(`${CAL}/calepinages/${cal.id}/sync-devis/`, { ...T, headers: csrf ? { 'X-CSRFToken': csrf } : {}, data: { devis: v1, apercu_confirme: true, jeton_apercu: ap.jeton } })
    const corps = await r.json().catch(() => ({}))
    console.log(`[2146 variante] sync-devis ${r.status()} : ${J(corps).slice(0, 600)}`)
    expect(r.status()).toBe(200)
    expect(corps.version_creee?.version).toBe(2)
    expect(Object.keys(corps.version_creee).sort()).toEqual(clesContrat())
    expect(await devisEnBase(v1), 'le devis envoyé ne bouge pas').toEqual(avant)
    expect((await devisEnBase(corps.version_creee.id)).statut).toBe('brouillon')
    const liens = await py(`from apps.calepinage.models import Calepinage, CalepinageVariante
sortie([CalepinageVariante.objects.get(pk=${Number(variante)}).devis_id, Calepinage.objects.get(pk=${Number(cal.id)}).devis_id])`)
    expect(liens, 'la variante suit la version 2, le calepinage garde son devis').toEqual([corps.version_creee.id, propre])
    const cree = (await devisEnBase(corps.version_creee.id)).ttc
    console.log(`[2146 variante] total annoncé ${ap.totaux.apres.ttc} ; total créé ${cree}`)
    expect(Number(cree), 'total annoncé = total créé (variante)').toBe(Number(ap.totaux.apres.ttc))
  } finally {
    await nettoyer(page, cal)
  }
})

// L'assistant (mêmes services, route que son relais appelle) : même réponse que l'écran.
etape('P81.ACAL2146-assistant', ['ACAL2146'], async ({ page, context, suivi }) => {
  await carteRefusee(context, suivi)
  const cal = await calepinageAvec('2146a', docPentu())
  try {
    await designerMateriel(cal.id)
    await poserReglages()
    await ouvrirPanneaux(page, cal.id)
    await expect(carteFacture(page)).toContainText(/panneaux/, { timeout: 240_000 })
    await carteFacture(page).click()
    await enregistrer(page, cal.id)
    await attendreSimulation(page.request, cal.id)
    const v1 = await devisEnvoye(page, cal, suivi)
    const avant = await devisEnBase(v1)
    await modifierPose(page, cal.id, 2)
    const a = await lireJson(await page.request.get(`${CAL}/calepinages/${cal.id}/publier-devis/apercu/`, T), 'apercu')
    console.log(`[2146 assistant] aperçu : ${J(a)}`)
    expect(a.version_creee?.version).toBe(2)
    const csrf = (await page.context().cookies()).find((c) => c.name === 'csrftoken')?.value
    const r = await page.request.post(`${CAL}/calepinages/${cal.id}/publier-devis/`, {
      ...T, headers: csrf ? { 'X-CSRFToken': csrf } : {},
      data: { devis: a.devis.id, ancien_total_ttc: a.ancien_total_ttc, nouveau_total_ttc: a.nouveau_total_ttc },
    })
    const corps = await r.json().catch(() => ({}))
    console.log(`[2146 assistant] publication ${r.status()} : ${J(corps).slice(0, 700)}`)
    expect(r.status()).toBeLessThan(300)
    expect(corps.version_creee?.version).toBe(2)
    console.log(`[2146 contrat] version_creee servie ${J(corps.version_creee)}`)
    expect(Object.keys(corps.version_creee).sort(), 'clés de version_creee = échantillon committé').toEqual(clesContrat())
    expect(Object.keys(corps.version_creee.remplace).sort()).toEqual(['id', 'reference'])
    expect(await devisEnBase(v1), 'le devis envoyé ne bouge pas').toEqual(avant)
    const v2 = await devisEnBase(corps.version_creee.id)
    expect(v2.statut).toBe('brouillon')
    expect(Number(v2.ttc), 'total annoncé = total créé').toBe(Number(a.nouveau_total_ttc))
    const resume = (await py(`from apps.calepinage.agent_actions import PUBLIER_DEVIS
sortie({'t': PUBLIER_DEVIS.confirm_summary})`)).t
    console.log(`[2146 assistant] résumé de confirmation : « ${resume} »`)
    expect(resume, 'le résumé de confirmation ne dit pas le contraire du geste').not.toContain('corrigé en place')
  } finally {
    await nettoyer(page, cal)
  }
})

// Deuxième envoi : la version 2 envoyée, la mise à jour crée la version 3 — l'écran doit dire « version 3 ».
etape('P81.ACAL2146-version3', ['ACAL2146'], async ({ page, context, suivi }) => {
  await carteRefusee(context, suivi)
  const cal = await calepinageAvec('2146v3', docPentu())
  try {
    await designerMateriel(cal.id)
    await poserReglages()
    await ouvrirPanneaux(page, cal.id)
    await expect(carteFacture(page)).toContainText(/panneaux/, { timeout: 240_000 })
    await carteFacture(page).click()
    await enregistrer(page, cal.id)
    await attendreSimulation(page.request, cal.id)
    const v1 = await devisEnvoye(page, cal, suivi)
    await py(`from apps.ventes.models import Devis
Devis.objects.filter(pk=${v1}).update(version=2)
sortie(1)`)
    await modifierPose(page, cal.id, 2)
    const apercu = await apercuDeMiseAJour(page, cal.id)
    const texte = aplat(await apercu.innerText())
    console.log(`[2146 V3] aperçu : « ${texte} »`)
    await capturer(page, 'ACAL2146-v3-annonce', page.getByTestId('cal-devis-resync-confirmer'))
    expect(texte, 'le devis envoyé est déjà une version 2 : l’écran annonce la version 3').toContain('crée une version 3')
    await expect(page.getByTestId('cal-devis-resync-confirmer')).toHaveText('Créer la version 3')
  } finally {
    await nettoyer(page, cal)
  }
})

// ───────────────────────────── ACAL2152 ─────────────────────────────
/** Mots d'insistance : liste fermée de mots français écrits tout en capitales. */
const INSISTANCE = /(?<![\p{L}\d_-])(UNE|UN|DEUX|PAS|NON|NE|NI|NE PAS|JAMAIS|TOUJOURS|SEUL|SEULE|SEULEMENT|AUCUN|AUCUNE|TOUT|TOUTE|TOUS|DONC|MAIS|AVANT|APRÈS|SANS|AVEC|PLUS|MOINS|BORNE|HAUTE|BASSE|MÊME|DOIT|LA|LE|LES|DE|DU|DES|ET|OU|EST|SONT)(?![\p{L}\d_-])/gu




})

test.describe('relevé, obstacles, chaînes, rapport (reprise du lot 17)', () => {
// Acceptation en direct — groupe ACAL, lot 17 (cloud8-L) : ACAL2164, ACAL2165, ACAL1641, ACAL2052, ACAL2035.
// Gestes réels (souris, doigt, clavier). La carte est montée par le patron ACAL377 (clé factice servie par
// `design-context`, MapTiler refusé 403, déclaré). `builderApi` ne sert qu'à LIRE le document vivant.
// Données propres à chaque étape, préfixées « cloud8-L ».

test.describe.configure({ timeout: 900_000 })
test.use({ viewport: { width: 1440, height: 900 }, actionTimeout: 60_000 })

const CAL = `${API_DJANGO}/calepinage`
const T = { timeout: 120_000 }
const BUREAU = { width: 1440, height: 900 }
const TEL = { width: 390, height: 844 }
const J = JSON.stringify
const marque = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`.toUpperCase()
const plat = (s) => String(s ?? '').replace(/[\s\u00a0\u202f]+/g, ' ').trim()

/** Sondes de LECTURE posées avant le code de la page (reprises d'acal14). */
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

const contextes = []
test.afterEach(async () => { for (const c of contextes.splice(0)) await c.close().catch(() => undefined) })

async function capturer(page, nom) {
  const dossier = join(RACINE, 'docs/audits/acceptation/ACAL/captures')
  mkdirSync(dossier, { recursive: true })
  await page.screenshot({ path: join(dossier, `P81-${nom}.png`) })
}

// ───────────────────────────── données ─────────────────────────────
const PIN = { lat: 33.5731, lng: -7.5898 }
const PAN_A = [[-7.5899, 33.5732], [-7.5897, 33.5732], [-7.5897, 33.5730], [-7.5899, 33.5730]]
const PAN_B = [[-7.5896, 33.5732], [-7.5894, 33.5732], [-7.5894, 33.5730], [-7.5896, 33.5730]]
const zone = (id, label, vertices, extra = {}) => ({
  id, label, vertices, roofType: 'pitched', pitchDeg: 15, facingAzimuthDeg: 180, facingManual: true, ...extra,
})
const unPan = () => ({ version: 2, pin: PIN, activeAreaId: 'z1', zones: [zone('z1', 'Pan sud', PAN_A)] })
const vierge = () => ({ version: 2, pin: PIN, zones: [] })

async function calepinageAvec(tag, layout, { facture = '3000', module = null } = {}) {
  const m = marque()
  return py(`import json
from decimal import Decimal as D
from apps.crm.models import Lead
from apps.calepinage.models import Calepinage
from apps.ventes.domain.geometrie import layout_hash
co = U.objects.get(username='demo_admin').company
kw = {'facture_hiver': D('${facture}')} if ${facture ? 'True' : 'False'} else {}
lead = Lead.objects.create(company=co, nom='cloud8-L ${tag} ${m}', ville='Casablanca', type_installation='residentiel', **kw)
lay = json.loads(${J(J(layout))})
c = Calepinage.objects.create(company=co, lead_id=lead.pk, titre='cloud8-L ${tag} ${m}', roof_layout=lay, layout_hash=layout_hash(lay))
if ${module ? Number(module) : 0}:
    c.resultat = {'entree_electrique': {'module_produit': ${module ? Number(module) : 0}}}
    c.save(update_fields=['resultat'])
sortie({'id': c.pk, 'lead': lead.pk, 'titre': c.titre})`)
}

async function nettoyer(page, ...cals) {
  const ids = cals.filter(Boolean)
  if (!ids.length) return
  await page?.close().catch(() => {}) // fermer n'arme pas `beforeunload` (saisie en cours)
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

// ───────────────────────────── montage ─────────────────────────────
async function carteRefusee(context, suivi) {
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    try {
      const reelle = await route.fetch()
      const corps = await reelle.json()
      corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-acal17', mapboxToken: null }
      await route.fulfill({ response: reelle, json: corps })
    } catch { /* page fermée pendant la requête */ }
  })
  suivi.attendre(/api\.maptiler\.com/, 403)
  await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({
    status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}',
  }))
}
const simulationAutoAttendue = (suivi) => suivi.attendre(/\/calepinages\/\d+\/simuler\//, 409)

/** Contexte téléphone 390 × 844 TACTILE, même session ; la page de bureau du fixture est fermée. */
async function telephone(page, context, suivi, testInfo) {
  const ctx = await context.browser().newContext({
    baseURL: testInfo.project.use.baseURL, storageState: await context.storageState(),
    viewport: TEL, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
    locale: 'fr-FR', timezoneId: 'Africa/Casablanca', serviceWorkers: 'block',
  })
  contextes.push(ctx)
  await ctx.addInitScript(sondes)
  await carteRefusee(ctx, suivi)
  await page.close()
  const p = await ctx.newPage()
  suivi.surveiller(p)
  p.setDefaultTimeout(60_000)
  return { ctx, p }
}

const attendreCarteImmobile = (page) => expect.poll(() => page.evaluate(() => {
  const m = window.__carteAtelier?.()
  return !!m && !m.isMoving() && !m.isEasing?.()
}), { timeout: 90_000, message: 'carte immobile' }).toBe(true)

const images = (page, n = 30) => page.evaluate((k) => new Promise((r) => {
  let i = 0
  const f = () => { i += 1; if (i >= k) r(); else requestAnimationFrame(f) }
  requestAnimationFrame(f)
}), n)

async function ouvrirAtelier(page, id, { onglet = null, expert = false, hydrate = true } = {}) {
  await page.goto(`/calepinage/${id}?${onglet ? `onglet=${onglet}` : ''}${expert ? '&mode=expert' : ''}`)
  await expect(page.getByTestId('cal-barre-projet'), 'barre du projet').toBeVisible({ timeout: 240_000 })
  await expect(page.locator('#rp9-status'), 'atelier chargé').not.toHaveText(/^Chargement/, { timeout: 240_000 })
  await expect.poll(() => page.evaluate(() => !!window.__carteAtelier?.() && !!window.__builderApi?.()), { ...T, message: 'carte et atelier prêts' }).toBe(true)
  if (hydrate) {
    await expect.poll(() => page.evaluate(() => window.__builderApi()?.serializeLayout?.()?.zones?.length ?? 0), { timeout: 240_000, message: 'pans chargés' }).toBeGreaterThan(0)
  }
  await attendreCarteImmobile(page)
}
const docVivant = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__builderApi()?.serializeLayout?.() ?? null)))

/** Thème clair / sombre par la préférence de l'ERP (`taqinor-theme`), puis rechargement. */
async function theme(page, valeur) {
  if (!page.url().startsWith('http')) await page.goto('/calepinage')
  await page.evaluate((v) => localStorage.setItem('taqinor-theme', v), valeur)
}
const lireTheme = (page) => page.evaluate(() => ({
  classe: document.documentElement.className, attribut: document.documentElement.dataset.theme || null,
  fond: getComputedStyle(document.body).backgroundColor,
}))

// ═════════════════════════════ ACAL2164 ═════════════════════════════
// Point 1 — liste : la date du pied de carte se lit entière, deux largeurs, clair et sombre.
etape('P81.ACAL2164-liste', ['ACAL2164'], async ({ page }) => {
  const cal = await calepinageAvec('LISTE', unPan())
  const ecarts = []
  try {
    for (const [nomTaille, taille] of [['bureau', BUREAU], ['telephone', TEL]]) {
      for (const t of ['light', 'dark']) {
        await page.setViewportSize(taille)
        await theme(page, t)
        await page.goto('/calepinage?q=cloud8-L')
        const cartes = page.locator('.cliste-carte')
        await expect(cartes.first()).toBeVisible({ timeout: 120_000 })
        const carte = cartes.filter({ hasText: cal.titre })
        await expect(carte, 'ma carte est dans la liste').toHaveCount(1, T)
        await carte.scrollIntoViewIfNeeded()
        const lu = await page.locator('.cliste-modifie').evaluateAll((els) => els.map((e) => {
          const r = e.getBoundingClientRect()
          const c = e.closest('.cliste-carte').getBoundingClientRect()
          const voisins = [...e.parentElement.children].filter((v) => v !== e).map((v) => v.getBoundingClientRect())
          return {
            texte: e.textContent, coupe: e.scrollWidth - e.clientWidth, dansCarte: r.right <= c.right + 0.5 && r.bottom <= c.bottom + 0.5 && r.left >= c.left - 0.5,
            recouvre: voisins.some((v) => v.width && v.left < r.right - 0.5 && v.right > r.left + 0.5 && v.top < r.bottom - 0.5 && v.bottom > r.top + 0.5),
          }
        }))
        const vu = await lireTheme(page)
        console.log(`[2164-LISTE ${nomTaille} ${t}] ${J({ vu, n: lu.length, ex: lu.slice(0, 2) })}`)
        if (t === 'dark') expect(vu.classe + vu.attribut, 'thème sombre appliqué').toMatch(/dark/)
        const fautes = lu.filter((x) => !/^Modifié .+\S$/.test(plat(x.texte)) || x.coupe > 0 || !x.dansCarte || x.recouvre || /…|\.\.\./.test(x.texte))
        if (fautes.length) ecarts.push({ nomTaille, t, fautes })
        await capturer(page, `ACAL2164-liste-${nomTaille}-${t === 'dark' ? 'sombre' : 'clair'}`)
      }
    }
    expect(ecarts).toEqual([])
  } finally {
    await theme(page, 'light').catch(() => {})
    await nettoyer(page, cal)
  }
})

// Point 2 — relevé : toucher « Largeur » ne dessine qu'un anneau.
etape('P81.ACAL2164-releve', ['ACAL2164'], async ({ page }) => {
  const cal = await calepinageAvec('RELEVE', unPan())
  const ecarts = []
  try {
    for (const [nomTaille, taille] of [['bureau', BUREAU], ['telephone', TEL]]) {
      for (const t of ['light', 'dark']) {
        await page.setViewportSize(taille)
        await theme(page, t)
        await page.goto(`/calepinage/${cal.id}/releve`)
        const champ = page.locator('.cal-tel-saisie').filter({ has: page.locator('input') })
          .locator('input[aria-label*="argeur" i]').or(page.getByLabel(/^Largeur/)).first()
        await expect(champ).toBeVisible({ timeout: 120_000 })
        await champ.scrollIntoViewIfNeeded()
        const styles = () => champ.evaluate((el) => {
          const chaine = []
          for (let n = el, i = 0; n && i < 4; n = n.parentElement, i += 1) {
            const s = getComputedStyle(n)
            chaine.push({
              qui: `${n.tagName.toLowerCase()}.${[...n.classList].join('.')}`,
              ombre: s.boxShadow, contour: s.outlineStyle === 'none' || parseFloat(s.outlineWidth) === 0 || s.outlineColor === 'rgba(0, 0, 0, 0)' ? 'aucun' : `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`,
            })
          }
          return chaine
        })
        await champ.evaluate((el) => el.blur())
        const avant = await styles()
        await champ.click()
        await expect(champ).toBeFocused()
        await stable(page) // transition du style de focus
        const apres = await styles()
        const anneaux = apres.filter((x, i) => (x.ombre !== avant[i].ombre && x.ombre !== 'none') || (x.contour !== avant[i].contour && x.contour !== 'aucun'))
        console.log(`[2164-RELEVE ${nomTaille} ${t}] ${J(anneaux)}`)
        if (anneaux.length !== 1) ecarts.push({ nomTaille, t, anneaux, apres })
        await capturer(page, `ACAL2164-releve-${nomTaille}-${t === 'dark' ? 'sombre' : 'clair'}`)
      }
    }
    expect(ecarts).toEqual([])
  } finally {
    await theme(page, 'light').catch(() => {})
    await nettoyer(page, cal)
  }
})

// Point 3 — tracé : « Terminer le tracé » ne recouvre pas la pile de zoom.
async function trace({ page, context, suivi, testInfo }, taille) {
  simulationAutoAttendue(suivi)
  await carteRefusee(context, suivi)
  const tel = taille === TEL
  const cal = await calepinageAvec(tel ? 'TRACE-TEL' : 'TRACE', vierge())
  let p = page
  const ecarts = []
  try {
    if (tel) ({ p } = await telephone(page, context, suivi, testInfo))
    await ouvrirAtelier(p, cal.id, { hydrate: false })
    const terminer = p.locator('#rp9-finish')
    const poses = []
    for (let i = 0; i < 3; i += 1) {
      await images(p, 20)
      const pt = await p.evaluate((deja) => {
        const c = document.getElementById('rp9-map').getBoundingClientRect()
        for (let y = Math.min(innerHeight - 10, c.bottom - 10); y > c.top; y -= 8) {
          for (let x = c.left + 30; x < c.right - 90; x += 10) {
            const libre = [[0, 0], [-12, 0], [12, 0], [0, -8], [0, 8]].every(([dx, dy]) => document.elementFromPoint(x + dx, y + dy)?.classList.contains('maplibregl-canvas'))
            const aligne = deja.length === 2 && Math.abs((deja[1].x - deja[0].x) * (y - deja[0].y) - (deja[1].y - deja[0].y) * (x - deja[0].x)) < 2500
            if (libre && !aligne && deja.every((d) => Math.hypot(d.x - x, d.y - y) > 60)) return { x, y }
          }
        }
        return null
      }, poses)
      expect(pt, `coin ${i + 1} : de la carte libre`).not.toBeNull()
      poses.push(pt)
      if (tel) await p.touchscreen.tap(pt.x, pt.y)
      else await p.mouse.click(pt.x, pt.y)
      const debut = Date.now()
      await p.waitForFunction((d) => Date.now() - d >= 400, debut, { polling: 50 }) // anti double-clic
    }
    await expect(terminer, '« Terminer le tracé » actif après trois coins').toBeEnabled({ timeout: 30_000 })
    await expect(terminer).toBeVisible()
    for (const t of ['light', 'dark']) {
      // Le thème se bascule en place (classe de la racine) : un rechargement perdrait le tracé en cours.
      await p.evaluate((v) => { document.documentElement.classList.toggle('dark', v === 'dark'); document.documentElement.dataset.theme = v }, t)
      await images(p, 20)
      const geo = await p.evaluate(() => {
        const r = (e) => { const b = e.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), d: Math.round(b.right), b: Math.round(b.bottom) } }
        const barre = document.getElementById('rp9-finish').parentElement
        const zoom = [...document.querySelectorAll('.rp9-map-wrap .maplibregl-ctrl-group')].filter((e) => e.getBoundingClientRect().width)
        const boutons = [...document.querySelectorAll('.rp9-map-wrap .maplibregl-ctrl-group button')].filter((e) => e.getBoundingClientRect().width)
        return {
          terminer: r(document.getElementById('rp9-finish')), barre: r(barre), zoom: zoom.map(r),
          boutons: boutons.map((e) => { const b = e.getBoundingClientRect(); const dessus = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return { nom: e.getAttribute('aria-label') || e.title, ...r(e), libre: e === dessus || e.contains(dessus) } }),
          largeur: innerWidth,
        }
      })
      console.log(`[2164-TRACE ${taille.width} ${t}] ${J(geo)}`)
      expect(geo.zoom.length, 'une pile de zoom est à l’écran').toBeGreaterThan(0)
      const croise = (a, b) => a.x < b.d && b.x < a.d && a.y < b.b && b.y < a.b
      const fautes = [
        ...geo.zoom.filter((z) => croise(geo.barre, z) || croise(geo.terminer, z)).map((z) => ({ recouvre: z })),
        ...geo.boutons.filter((b) => !b.libre && b.b <= taille.height).map((b) => ({ boutonMasque: b })),
        ...(geo.terminer.x < 0 || geo.terminer.d > geo.largeur ? [{ horsEcran: geo.terminer }] : []),
      ]
      if (fautes.length) ecarts.push({ t, fautes })
      await capturer(p, `ACAL2164-trace-${tel ? 'telephone' : 'bureau'}-${t === 'dark' ? 'sombre' : 'clair'}`)
    }
    expect(ecarts).toEqual([])
  } finally {
    await nettoyer(p, cal)
  }
}
etape('P81.ACAL2164-trace-bureau', ['ACAL2164'], (o) => trace(o, BUREAU))
etape('P81.ACAL2164-trace-tel', ['ACAL2164'], (o) => trace(o, TEL))

// Point 4 — onglet Fixation : la « Règle appliquée » de chaque ligne se lit.
etape('P81.ACAL2164-fixation', ['ACAL2164'], async ({ page, context, suivi }) => {
  await carteRefusee(context, suivi)
  simulationAutoAttendue(suivi)
  const cal = await calepinageAvec('FIXATION', unPan())
  const sys = await py(`from apps.calepinage.models import SystemeFixation as S, ComposantFixation as C
co = U.objects.get(username='demo_admin').company
S.objects.filter(company=co, code='cloud8-l-sys').delete()
s = S.objects.create(company=co, code='cloud8-l-sys', libelle='cloud8-L système de preuve', provenance='cloud8-L : saisie de preuve')
C.objects.create(company=co, systeme=s, role='rail', libelle='cloud8-L rail', unite='m', regle={'base': 'longueur_rangees_m', 'facteur': 2}, source='cloud8-L', ordre=1)
C.objects.create(company=co, systeme=s, role='crochet', libelle='cloud8-L crochet', unite='u', regle={'base': 'modules', 'facteur': 4}, source='cloud8-L', ordre=2)
sortie(s.pk)`)
  const ecarts = []
  try {
    await ouvrirAtelier(page, cal.id, { onglet: 'fixation', expert: true })
    for (const [nomTaille, taille] of [['bureau', BUREAU], ['telephone', TEL]]) {
      for (const t of ['light', 'dark']) {
        await page.setViewportSize(taille)
        await theme(page, t)
        await ouvrirAtelier(page, cal.id, { onglet: 'fixation', expert: true })
        const panneau = page.getByTestId('calx360-panneau')
        await expect(panneau).toBeAttached({ timeout: 120_000 })
        const cellules = page.locator('[data-testid^="calx360-regle-"]')
        await expect(cellules.first()).toBeAttached({ timeout: 60_000 })
        await cellules.first().scrollIntoViewIfNeeded()
        const lu = await cellules.evaluateAll((els) => els.map((e) => {
          e.scrollIntoView({ block: 'center' })
          const r = e.getBoundingClientRect()
          const p = e.closest('[data-testid="calx360-nomenclature"]').getBoundingClientRect()
          const dessus = document.elementFromPoint(r.left + Math.min(20, r.width / 2), r.top + r.height / 2)
          return {
            etiquette: getComputedStyle(e, '::before').content, texte: e.textContent, coupe: e.scrollWidth - e.clientWidth,
            dedans: r.width > 0 && r.left >= p.left - 0.5 && r.right <= p.right + 0.5 && r.right <= innerWidth && r.left >= 0,
            visible: !!dessus && (e === dessus || e.contains(dessus)),
          }
        }))
        console.log(`[2164-FIXATION ${nomTaille} ${t}] ${J(lu)}`)
        expect(lu.length, 'deux lignes de nomenclature').toBe(2)
        const fautes = lu.filter((x) => !x.etiquette.includes('Règle appliquée') || !plat(x.texte) || x.texte === '—' || x.coupe > 0 || !x.dedans || !x.visible)
        if (fautes.length) ecarts.push({ nomTaille, t, fautes })
        await cellules.last().evaluate((e) => e.scrollIntoView({ block: 'center' }))
        await capturer(page, `ACAL2164-fixation-${nomTaille}-${t === 'dark' ? 'sombre' : 'clair'}`)
      }
    }
    expect(ecarts).toEqual([])
  } finally {
    await theme(page, 'light').catch(() => {})
    await nettoyer(page, cal)
    await py(`from apps.calepinage.models import SystemeFixation as S
S.objects.filter(pk=${Number(sys)}).delete()
sortie(1)`)
  }
})

// Points 5 et 6 — accords au singulier et « 3,6 » / « 2,16 » kWc.
const rect = (largeurM, hauteurM, id = 'z1') => {
  const dLng = largeurM / (111_320 * Math.cos((PIN.lat * Math.PI) / 180))
  const dLat = hauteurM / 110_900
  const x = -7.5899
  const y = 33.5732
  return zone(id, 'Pan sud', [[x, y], [x + dLng, y], [x + dLng, y - dLat], [x, y - dLat]])
}
const petit = (l, h) => ({ version: 2, pin: PIN, activeAreaId: 'z1', zones: [rect(l, h)] })
const lignes = (page, motif) => page.evaluate((m) => {
  const re = new RegExp(m, 'i')
  return [...new Set(document.body.innerText.split('\n').map((x) => x.replace(/[\s\u00a0\u202f]+/g, ' ').trim()).filter((x) => re.test(x)))]
}, motif)
const poses = async (page) => (await docVivant(page))?.zones?.[0]?.geometry?.panels?.length ?? 0

async function etapePanneaux(page, id) {
  // Les contrôles du constructeur (`#rp9-need-*`) sont ceux du mode EXPERT (voir acal10).
  await ouvrirAtelier(page, id, { expert: true })
  await page.getByTestId('cal-etape-panneaux').click()
  await expect(page.locator('#rp9-need-input')).toBeAttached(T)
  await page.locator('#rp9-need-input').scrollIntoViewIfNeeded().catch(() => {})
  await expect(page.locator('#rp9-need-input')).toBeVisible(T)
}
/** Page neuve : quitter un atelier à saisie non enregistrée arme `beforeunload` ; fermer la page ne l'arme pas. */
async function neuve(context, suivi, ancienne, taille, t) {
  await ancienne?.close().catch(() => {})
  const p = await context.newPage()
  suivi.surveiller(p)
  p.setDefaultTimeout(60_000)
  await p.setViewportSize(taille)
  await theme(p, t)
  return p
}
async function saisirBesoin(page, n) {
  const champ = page.locator('#rp9-need-input')
  await expect(champ).toBeEnabled(T)
  await champ.fill(String(n))
  await champ.press('Tab')
  await images(page, 60)
  await stable(page)
}

etape('P81.ACAL2164-accords', ['ACAL2164'], async ({ page: initiale, context, suivi }) => {
  let page = initiale
  await carteRefusee(context, suivi)
  simulationAutoAttendue(suivi)
  const cals = []
  const ecarts = []
  try {
    let cal = null
    for (const [l, h] of [[2.8, 2], [3, 2.2], [2.4, 3.2], [2.8, 2.4], [2.6, 3], [2, 3], [3.2, 2], [3.2, 2.4]]) {
      const c = await calepinageAvec('ACCORDS', petit(l, h))
      cals.push(c)
      if (page.isClosed()) page = await neuve(context, suivi, null, BUREAU, 'light')
      await etapePanneaux(page, c.id)
      await saisirBesoin(page, 8)
      const n = await poses(page)
      console.log(`[2164-ACCORDS] ${l} x ${h} m : ${n} posé(s)`)
      if (n === 1) { cal = c; break }
      await page.close()
    }
    expect(cal, 'un pan qui ne tient qu’un panneau').not.toBeNull()
    for (const [nomTaille, taille] of [['bureau', BUREAU], ['telephone', TEL]]) {
      for (const t of ['light', 'dark']) {
        page = await neuve(context, suivi, page, BUREAU, t)
        await etapePanneaux(page, cal.id)
        await saisirBesoin(page, 8)
        await page.setViewportSize(taille)
        await images(page, 60)
        const dit = await lignes(page, 'panneau|tient|tiennent|posés?')
        const note = plat(await page.locator('#rp9-need-note').innerText())
        console.log(`[2164-ACCORDS ${nomTaille} ${t}] note=${J(note)} dit=${J(dit)}`)
        const fautes = dit.filter((x) => /(^|[^\d,])1 (panneaux|posés|tiennent)\b|seuls 1\b|\b1 tiennent\b/i.test(x))
        if (fautes.length) ecarts.push({ nomTaille, t, fautes })
        if (!dit.some((x) => /(^|[^\d,])1 (panneau(?!x)|posé(?!s))|seul 1 tient/i.test(x))) ecarts.push({ nomTaille, t, singulierAbsent: dit })
        await page.locator('#rp9-need-note').scrollIntoViewIfNeeded({ timeout: 5_000 }).catch(() => {})
        await capturer(page, `ACAL2164-accords-${nomTaille}-${t === 'dark' ? 'sombre' : 'clair'}`)
        if (nomTaille === 'bureau') {
          const fautif = page.getByText(/^1 panneaux ·/).first()
          await fautif.scrollIntoViewIfNeeded({ timeout: 5_000 }).then(() => capturer(page, `ACAL2164-accords-liste-${t === 'dark' ? 'sombre' : 'clair'}`)).catch(() => console.log('ligne « 1 panneaux » absente'))
        }
      }
    }
    expect(ecarts).toEqual([])
  } finally {
    await nettoyer(page, ...cals)
  }
})

const module720 = () => py(`from decimal import Decimal as D
from django.apps import apps
co = U.objects.get(username='demo_admin').company
P = apps.get_model('stock', 'Produit'); F = apps.get_model('stock', 'FicheTechnique')
p = P.objects.filter(company=co, nom='${MODULE_G}').first()
if not p:
    p = P.objects.create(company=co, nom='${MODULE_G}', sku='CLOUD8G-720', prix_vente=D('1500'), prix_achat=D('999'), quantite_stock=50)
    F.objects.create(company=co, produit=p, type_fiche='module', pmax_wc=D('720'), vmp_v=D('41.5'), voc_v=D('49.6'), isc_a=D('18.4'), imp_a=D('17.4'), temp_coeff_voc_pct_c=D('-0.27'), temp_coeff_pmax_pct_c=D('-0.35'), longueur_mm=2384, largeur_mm=1303)
sortie(p.pk)`)

/** « Module du pan » (Expert) : le module de 720 W de la preuve. */
async function choisir720(page) {
  const liste = page.locator('#rp9-pan-module-select')
  await liste.scrollIntoViewIfNeeded()
  const valeur = await liste.locator('option', { hasText: MODULE_G }).first().getAttribute('value')
  await liste.selectOption(valeur)
  await images(page, 60)
}

etape('P81.ACAL2164-kwc', ['ACAL2164'], async ({ page: initiale, context, suivi }) => {
  let page = initiale
  await carteRefusee(context, suivi)
  simulationAutoAttendue(suivi)
  const produit = await module720()
  const cal = await calepinageAvec('KWC', unPan(), { module: produit })
  const ecarts = []
  try {
    for (const [nomTaille, taille] of [['bureau', BUREAU], ['telephone', TEL]]) {
      for (const t of ['light', 'dark']) {
        for (const n of [5, 3]) {
          page = await neuve(context, suivi, page, BUREAU, t)
          await etapePanneaux(page, cal.id)
          await choisir720(page)
          await saisirBesoin(page, n)
          await page.setViewportSize(taille)
          await images(page, 60)
          await expect.poll(() => poses(page), { ...T, message: `${n} panneaux posés` }).toBe(n)
          await images(page, 60)
          const vu = { etape: await lignes(page, 'kWc') }
          vu.comparatif = await page.evaluate(() => [...document.querySelectorAll('#rp9-compare tr')].map((tr) => [...tr.children].map((c) => c.textContent.replace(/\s+/g, ' ').trim())))
          await capturer(page, `ACAL2164-kwc${n}-${nomTaille}-${t === 'dark' ? 'sombre' : 'clair'}`)
          // Onglet Allées du MÊME dessin non enregistré : bascule d'onglet sans rechargement.
          await page.setViewportSize(BUREAU)
          await page.getByRole('tab', { name: /All[ée]es/ }).or(page.getByRole('button', { name: /^All[ée]es/ })).first().click({ timeout: 10_000 }).catch(() => console.log('onglet Allées : pas de bouton, lecture de la section à l’écran'))
          await page.setViewportSize(taille)
          await images(page, 60)
          vu.allees = await lignes(page, 'kWc')
          await page.getByRole('button', { name: /Chercher l.allée gratuite/ }).first().click({ timeout: 5_000 }).catch(() => console.log('« Chercher l’allée gratuite » non cliquable ici'))
          await stable(page)
          vu.suggestion = plat(await page.getByTestId('cal-allees-suggestion').first().textContent({ timeout: 3_000 }).catch(() => 'absente'))
          console.log(`[2164-KWC ${nomTaille} ${t} ${n}] suggestion=${J(vu.suggestion)}`)
          vu.panneauAllees = plat(await page.getByTestId('cal-panneau-allees').first().textContent({ timeout: 5_000 }).catch(() => 'absent'))
          console.log(`[2164-KWC ${nomTaille} ${t} ${n}] ${J({ ...vu, etape: vu.etape.filter((x) => !x.includes('cloud8')), allees: vu.allees.length, comparatif: vu.comparatif.map((l) => l[2]) })}`)
          await page.getByTestId('cal-panneau-allees').first().scrollIntoViewIfNeeded({ timeout: 5_000 }).then(() => capturer(page, `ACAL2164-kwc${n}-allees-${nomTaille}-${t === 'dark' ? 'sombre' : 'clair'}`)).catch(() => {})
          // « la règle de l'ERP » : deux décimales utiles, jamais l'arrondi à une décimale (3,6 et 2,16).
          const lus = [...vu.etape.filter((x) => !/conception du lead|11,36/i.test(x)).join(' ').matchAll(/([\d]+(?:,\d+)?) kWc/g), ...[]].map((m) => m[1])
          const tous = [...lus, ...vu.comparatif.slice(0).map((l) => l[2]).filter((x) => /^\d/.test(x || ''))]
          const admis = n === 5 ? ['3,6', '3,60'] : ['2,16']
          const autres = [...new Set(tous)].filter((x) => !admis.includes(x))
          if (!tous.length || autres.length || new Set(tous.map((x) => Number(x.replace(',', '.')))).size > 1) ecarts.push({ nomTaille, t, n, lus: [...new Set(tous)] })
        }
      }
    }
    expect(ecarts).toEqual([])
  } finally {
    await theme(page, 'light').catch(() => {})
    await nettoyer(page, cal)
  }
})

// ═════════════════════════════ ACAL1641 (+ ACAL2165 point 1) ═════════════════════════════
const CHAINE_N = /^\s*Chaîne \d+/
const NON_RACCORDE = /^\s*Non raccordé/
for (const passage of [1, 2]) {
  etape(`P81.ACAL1641-survol-passage${passage}`, ['ACAL1641', 'ACAL2165'], async ({ page, context, suivi }) => {
    let lead = null
    try {
  const CAL = `${API_DJANGO}/calepinage`
  const T = { timeout: 120_000 }
  await carteRefusee(context, suivi)
  simulationAutoAttendue(suivi)
  await context.addInitScript(sondeCarte)
  // 1) Le banc : toit, 12 modules posés, matériel désigné ⇒ l'affectation automatique est SERVIE (une chaîne par module).
  const exemple = JSON.parse(readFileSync(join(RACINE, 'backend/django_core/apps/calepinage/contract_samples/roof_layout_v2.schema.json'), 'utf8')).exemple
  const banc = await poserBanc(page.request, { exemple, variante: 'complet', delaiSimulationMs: 120_000 })
  console.log(`[ACAL1641] banc : calepinage ${banc.calId} · matériel ${JSON.stringify(banc.materiel)} · simulation ${banc.simulation.etat}`)
  expect(banc.materiel?.ok, `matériel du banc : ${banc.materiel?.raison}`).toBe(true)
  lead = banc.leadId
  const id = banc.calId
  // L'atelier repave le pan sur SA lattice : la pose du banc (posée par l'API, pas de 1,2 m pour un module de 1,3 m de large) n'est
  // pas celle qu'il rend, et la table servie ne nomme alors aucun module rendu (« câblage à refaire », appariement refusé exprès :
  // libellesAffectation.ts, lot 22). Comme un installateur, on retouche la pose (« − » puis « + ») et on ENREGISTRE le calepinage :
  // la pose stockée est celle rendue, l'affectation servie la suit.
  const ouvrirAtelier = async () => {
    await page.goto(`/calepinage/${id}?mode=expert`)
    await expect.poll(() => page.evaluate(() => Boolean(window.__taqinorRoofBooted)), { timeout: 240_000 }).toBe(true)
    await expect(page.locator('#rp9-status')).not.toHaveText(/^Chargement/)
    const barre = page.getByTestId('cal-enregistrer-calepinage')
    const enregistrer = barre.getByRole('button', { name: /Enregistrer le calepinage/ })
    await expect(enregistrer.or(barre.locator('[data-testid="cal-etat-enregistrement"].cal-etat-ok'))).toBeEnabled({ timeout: 240_000 })
    return { barre, enregistrer }
  }
  const outilDeplacer = async () => {
    if (!(await page.getByTestId('cal-mode-expert').isChecked())) {
      await page.getByTestId('cal-barre-projet').getByRole('button', { name: 'Expert' }).click()
    }
    const bascule = page.locator('#rp9-layout-toggle')
    await bascule.click()
    await expect(bascule).toHaveAttribute('aria-pressed', 'true')
  }
  const { barre, enregistrer } = await ouvrirAtelier()
  const aEnregistrer = await enregistrer.isVisible()
  if (aEnregistrer) {
    await enregistrer.click()
    await expect(barre.locator('[data-testid="cal-etat-enregistrement"].cal-etat-ok')).toBeVisible({ timeout: 120_000 })
  }
  const stockes = (await lireJson(await page.request.get(`${CAL}/calepinages/${id}/layout/`, T), 'layout')).roof_layout.zones[0].geometry.panels
  console.log(`[ACAL1641] atelier ouvert : modifié à l’ouverture ${aEnregistrer} · pose stockée ${JSON.stringify(stockes.map((q) => [q.n, q.cx, q.cy]))}`)
  const affectation = async () => (await lireJson(await page.request.get(`${CAL}/calepinages/${id}/resultat/`, T), 'résultat')).electrique?.affectation || []
  const avant = await affectation()
  console.log(`[ACAL1641] affectation servie avant : ${JSON.stringify(avant.map((l) => [l.module, l.chaine]))}`)
  expect(avant.length, 'l’affectation automatique est servie pour les modules posés').toBeGreaterThan(1)
  expect(avant.every((l) => Number.isInteger(l.chaine)), 'chaque module a une chaîne avant le décâblage').toBe(true)
  const cible = avant[Math.floor(avant.length / 2)].module

  // 2) LE GESTE ÉCRAN qui décâble UN module : sélection, numéros vides, « Affecter la sélection », « Enregistrer ».
  await page.goto(`/calepinage/${id}?onglet=affectation&mode=expert`)
  await expect(page.getByTestId('cal234-ecran')).toBeVisible({ timeout: 240_000 })
  const bouton = page.getByTestId(`cal234-module-${cible}`)
  await expect(bouton).toBeVisible({ timeout: 60_000 })
  await bouton.click()
  await expect(bouton).toHaveAttribute('aria-pressed', 'true')
  for (const champ of ['chaine', 'mppt', 'onduleur']) await expect(page.getByTestId(`cal234-champ-${champ}`)).toHaveValue('')
  const verdict = page.waitForResponse((r) => r.request().method() === 'POST' && /\/evaluer-electrique\/$/.test(new URL(r.url()).pathname)
    && /affectation_manuelle/.test(r.request().postData() || ''), T)
  await page.getByTestId('cal234-affecter').click()
  await verdict
  await expect(page.getByTestId('cal234-verdict-en-vol')).toBeHidden()
  const bloquants = await page.getByTestId('cal234-bloquant').allInnerTexts()
  expect(bloquants, 'aucun bloquant ne refuse le décâblage d’un module').toEqual([])
  const ecrit = page.waitForResponse((r) => r.request().method() === 'POST' && /\/entree-electrique\/$/.test(new URL(r.url()).pathname), T)
  await page.getByTestId('cal234-enregistrer').click()
  expect((await ecrit).ok(), 'l’affectation manuelle est enregistrée par le serveur').toBe(true)
  await expect(page.getByText('Affectation manuelle enregistrée.')).toBeVisible()
  const apres = await affectation()
  console.log(`[ACAL1641] affectation servie après : ${JSON.stringify(apres.map((l) => [l.module, l.chaine]))}`)
  expect(apres.find((l) => l.module === cible)?.chaine ?? null, `${cible} est servi hors chaîne`).toBeNull()
  expect(apres.filter((l) => l.module !== cible).every((l) => Number.isInteger(l.chaine)), 'les autres modules gardent leur chaîne').toBe(true)

  // 3) L'atelier rouvert, outil « Déplacer les panneaux », carte vue de dessus cadrée sur le toit.
  const lectures = []
  const t0 = Date.now()
  const noter = async (r) => {
    if (!/\/resultat\/$/.test(r.url())) return
    const d = await r.json().catch(() => null)
    lectures.push({ t: Date.now() - t0, enRecalcul: d?.conception?.en_recalcul ?? null, lignes: d?.electrique?.affectation?.length ?? null })
  }
  page.on('response', noter)
  await ouvrirAtelier()
  await outilDeplacer()
  await page.evaluate(() => document.getElementById('rp9-map').scrollIntoView({ block: 'center' }))
  let immobile = 0
  await expect.poll(() => page.evaluate(() => { const m = window.__carte440(); return !!m && !m.isMoving() })
    .then((ok) => { immobile = ok ? immobile + 1 : 0; return immobile }), { intervals: [500], timeout: 30_000, message: 'carte immobile' }).toBeGreaterThanOrEqual(2)
  const toit = (await lireJson(await page.request.get(`${CAL}/calepinages/${id}/layout/`, T), 'layout')).roof_layout.zones[0].vertices
  // L'atelier peut encore recadrer la carte après son ouverture : on cadre, puis on attend que la caméra
  // (centre, zoom, inclinaison, cap) soit IDENTIQUE sur plusieurs relevés avant de projeter le toit.
  const signatureCamera = () => page.evaluate(() => {
    const m = window.__carte440()
    if (!m || m.isMoving()) return 'en mouvement'
    const c = m.getCenter()
    return [c.lng.toFixed(7), c.lat.toFixed(7), m.getZoom().toFixed(3), m.getPitch().toFixed(1), m.getBearing().toFixed(1)].join('/')
  })
  const cameraStable = async () => {
    let precedente = null
    let pareilles = 0
    await expect.poll(async () => {
      const s = await signatureCamera()
      pareilles = s !== 'en mouvement' && s === precedente ? pareilles + 1 : 0
      precedente = s
      return pareilles
    }, { intervals: [1000], timeout: 45_000, message: 'caméra stable' }).toBeGreaterThanOrEqual(3)
    return precedente
  }
  await page.evaluate((sommets) => {
    const m = window.__carte440()
    const lng = sommets.map((p) => p[0])
    const lat = sommets.map((p) => p[1])
    m.jumpTo({ pitch: 0, bearing: 0 })
    m.fitBounds([[Math.min(...lng), Math.min(...lat)], [Math.max(...lng), Math.max(...lat)]], { padding: 80, duration: 0 })
  }, toit)
  const camera = await cameraStable()
  const cadre = await page.evaluate((sommets) => {
    const m = window.__carte440()
    const r = m.getContainer().getBoundingClientRect()
    const px = sommets.map((p) => m.project(p))
    return { x0: r.left + Math.min(...px.map((p) => p.x)), x1: r.left + Math.max(...px.map((p) => p.x)),
      y0: r.top + Math.min(...px.map((p) => p.y)), y1: r.top + Math.max(...px.map((p) => p.y)) }
  }, toit)

  // 4) La VRAIE souris balaie le toit ; la bulle est lue à chaque point.
  const bulle = page.locator('#rp11-ombrage-bulle')
  const lireBulle = () => page.evaluate(() => { const b = document.getElementById('rp11-ombrage-bulle'); return b && !b.hidden ? b.textContent : '' })
  // Un point trouvé est retenu en coordonnées géographiques : il désigne le même module quel que soit le cadrage.
  const versLieu = (x, y) => page.evaluate(([cx, cy]) => {
    const m = window.__carte440()
    const r = m.getContainer().getBoundingClientRect()
    return m.unproject([cx - r.left, cy - r.top]).toArray()
  }, [x, y])
  const versEcran = (lieu) => page.evaluate((l) => {
    const m = window.__carte440()
    const r = m.getContainer().getBoundingClientRect()
    const p = m.project(l)
    return { x: r.left + p.x, y: r.top + p.y }
  }, lieu)
  const vus = new Set()
  let raccorde = null
  let horsChaine = null
  for (let y = cadre.y0 + 6; y < cadre.y1 && !(raccorde && horsChaine); y += 18) {
    for (let x = cadre.x0 + 6; x < cadre.x1 && !(raccorde && horsChaine); x += 18) {
      await page.mouse.move(x, y)
      const texte = await lireBulle()
      if (texte) vus.add(texte.split(' · ')[0])
      if (!raccorde && CHAINE_N.test(texte)) raccorde = await versLieu(x, y)
      if (!horsChaine && NON_RACCORDE.test(texte)) horsChaine = await versLieu(x, y)
    }
  }
  const maintenant = await lireJson(await page.request.get(`${CAL}/calepinages/${id}/resultat/`, T), 'resultat')
  console.log(`[ACAL1641] lectures de /resultat/ par l'atelier ${J(lectures)} · relu au moment du balayage ${J({ enRecalcul: maintenant.conception?.en_recalcul ?? null, lignes: maintenant.electrique?.affectation?.length ?? null })}`)
  await capturer(page, `ACAL1641-balayage-passage${passage}`)
  console.log(`[ACAL1641] toit ${JSON.stringify(cadre)} · têtes de bulle lues : ${JSON.stringify([...vus])}`)
  expect(raccorde, `un module raccordé survolé dit « Chaîne N » (têtes lues : ${[...vus].join(' | ')})`).not.toBeNull()
  expect(horsChaine, `le module décâblé ${cible} survolé dit « Non raccordé » (têtes lues : ${[...vus].join(' | ')})`).not.toBeNull()

  // 5) Le geste lu : survol du module raccordé, puis du module hors chaîne, une fois la caméra posée
  //    (les lieux relevés sont reprojetés sur le cadrage du moment).
  const cameraFinale = await cameraStable()
  console.log(`[ACAL1641] caméra au balayage ${camera} · avant le geste ${cameraFinale}`)
  const pointRaccorde = await versEcran(raccorde)
  const pointHorsChaine = await versEcran(horsChaine)
  await page.mouse.move(pointRaccorde.x, pointRaccorde.y)
  await expect(bulle).toBeVisible()
  await expect(bulle).toContainText(CHAINE_N)
  const fond = () => bulle.evaluate((b) => ({ texte: b.textContent, fond: getComputedStyle(b).backgroundColor, couleur: getComputedStyle(b).color, opacite: getComputedStyle(b).opacity }))
  console.log(`[ACAL1641] bulle raccordée ${J(await fond())}`)
  await capturer(page, `ACAL1641-raccorde-passage${passage}`)
  await page.mouse.move(pointHorsChaine.x, pointHorsChaine.y)
  await expect(bulle).toBeVisible()
  await expect(bulle).toContainText(NON_RACCORDE)
  await expect(bulle).not.toContainText(CHAINE_N)
  console.log(`[ACAL1641] bulle non raccordée ${J(await fond())}`)
  await capturer(page, `ACAL1641-non-raccorde-passage${passage}`)
  // ACAL2165 point 1 : chaque tête de bulle lue au balayage commence par une majuscule.
  expect([...vus].filter((x) => x && x[0] !== x[0].toLocaleUpperCase('fr-FR')), 'têtes de bulle sans majuscule').toEqual([])
    } finally {
      if (lead) await nettoyer(page, { lead })
    }
  })
}

// ═════════════════════════════ ACAL2165 ═════════════════════════════
const obstacle = (id, lng, lat) => ({ id, centerLng: lng, centerLat: lat, lengthM: 0.8, widthM: 0.8, type: 'cheminee', heightM: 1.2 })
const obstaclesDe = async (page) => (await docVivant(page)).zones.map((z) => `${z.id}:${(z.obstacles || []).map((o) => o.id).join('+')}`)

etape('P81.ACAL2165-obstacles', ['ACAL2165'], async ({ page: initiale, context, suivi }) => {
  await carteRefusee(context, suivi)
  simulationAutoAttendue(suivi)
  const lay = { version: 2, pin: PIN, activeAreaId: 'z1', zones: [
    zone('z1', 'Pan ouest', PAN_A, { obstacles: [obstacle('obs-a', -7.5898, 33.5731)] }),
    zone('z2', 'Pan est', PAN_B, { obstacles: [obstacle('obs-b', -7.5895, 33.5731)] }),
  ] }
  const cal = await calepinageAvec('OBSTACLES', lay)
  let page = initiale
  try {
    await ouvrirAtelier(page, cal.id, { expert: true })
    const bouton = page.locator('#rp9-obstacle-clear')
    await bouton.scrollIntoViewIfNeeded()
    await expect(bouton).toHaveText('Effacer les obstacles de ce pan')
    expect(await obstaclesDe(page)).toEqual(['z1:obs-a', 'z2:obs-b'])
    await capturer(page, 'ACAL2165-obstacles-bureau-avant')
    await bouton.click()
    await expect.poll(() => obstaclesDe(page), T).toEqual(['z1:', 'z2:obs-b'])
    await capturer(page, 'ACAL2165-obstacles-bureau-apres')
    await enregistrer(page)
    page = await neuve(context, suivi, page, BUREAU, 'light')
    await ouvrirAtelier(page, cal.id, { expert: true })
    expect(await obstaclesDe(page), 'relu après rechargement').toEqual(['z1:', 'z2:obs-b'])
    await page.setViewportSize(TEL)
    await images(page, 60)
    const poignee = page.locator('.cal-tiroir-poignee:not([data-bord])')
    if (await poignee.getAttribute('aria-expanded') !== 'true') await poignee.click()
    const tel = page.locator('#rp9-obstacle-clear')
    await expect(tel).toBeVisible(T)
    await tel.scrollIntoViewIfNeeded()
    await expect(tel).toHaveText('Effacer les obstacles de ce pan')
    expect(await tel.evaluate((e) => e.scrollWidth <= e.clientWidth), 'libellé non coupé').toBe(true)
    await capturer(page, 'ACAL2165-obstacles-telephone')
  } finally {
    await nettoyer(page, cal)
  }
})

async function enregistrer(page) {
  const barre = page.getByTestId('cal-enregistrer-calepinage')
  await barre.getByRole('button', { name: /Enregistrer le calepinage/ }).click()
  await expect(barre.locator('[data-testid="cal-etat-enregistrement"].cal-etat-ok')).toBeVisible({ timeout: 120_000 })
}

etape('P81.ACAL2165-estouest', ['ACAL2165'], async ({ page: initiale, context, suivi }) => {
  await carteRefusee(context, suivi)
  simulationAutoAttendue(suivi)
  const lay = { version: 2, pin: PIN, activeAreaId: 'z1', zones: [zone('z1', 'Toit plat', PAN_A, { roofType: 'flat', pitchDeg: 0 })] }
  const cal = await calepinageAvec('ESTOUEST', lay)
  let page = initiale
  try {
    await ouvrirAtelier(page, cal.id, { expert: true })
    await page.getByTestId('cal-etape-panneaux').click()
    const carte = page.locator('[data-variant="eastwest"]')
    await expect(carte).toBeVisible(T)
    await carte.scrollIntoViewIfNeeded()
    const lire = async () => ({ figures: plat(await carte.locator('.rp9-variant-figures').innerText()), raison: plat(await carte.locator('.rp9-variant-why').innerText()) })
    const avant = await lire()
    console.log(`[2165-ESTOUEST avant] ${J(avant)}`)
    await capturer(page, 'ACAL2165-estouest-bureau-avant')
    await carte.click()
    await expect(carte).toHaveAttribute('aria-pressed', 'true', T)
    await images(page, 90)
    await stable(page)
    const n = await poses(page)
    const apres = await lire()
    console.log(`[2165-ESTOUEST posé] ${n} panneaux posés · ${J(apres)} · note ${J(plat(await page.locator('#rp9-need-note').innerText()))}`)
    await carte.scrollIntoViewIfNeeded()
    await capturer(page, 'ACAL2165-estouest-bureau-posee')
    const nombre = (x) => Number((x.match(/(\d+) panneaux?/) || [])[1])
    expect(nombre(avant.raison), 'raison de la carte avant le clic = posé').toBe(n)
    expect(nombre(avant.figures), 'chiffres de la carte avant le clic = posé').toBe(n)
    expect(nombre(apres.figures), 'chiffres après le clic = posé').toBe(n)
    // Besoin fixé plus petit que ce qui tient.
    await saisirBesoin(page, 6)
    await expect.poll(() => poses(page), T).toBe(6)
    await carte.scrollIntoViewIfNeeded()
    const petitBesoin = await lire()
    console.log(`[2165-ESTOUEST besoin 6] ${J(petitBesoin)} · pressée ${await carte.getAttribute('aria-pressed')} · tenait ${n}`)
    await capturer(page, 'ACAL2165-estouest-bureau-besoin6')
    await page.setViewportSize(TEL)
    await images(page, 60)
    const poignee = page.locator('.cal-tiroir-poignee:not([data-bord])')
    if (await poignee.getAttribute('aria-expanded') !== 'true') await poignee.click()
    await expect(carte).toBeVisible(T)
    await carte.scrollIntoViewIfNeeded()
    expect(nombre(plat(await carte.locator('.rp9-variant-figures').innerText())), 'au téléphone').toBe(6)
    await capturer(page, 'ACAL2165-estouest-telephone')
  } finally {
    await nettoyer(page, cal)
  }
})

etape('P81.ACAL2165-montrer', ['ACAL2165'], async ({ page, context, suivi, testInfo }) => {
  simulationAutoAttendue(suivi)
  const cal = await calepinageAvec('MONTRER', unPan())
  let p = page
  try {
    const { p: tel } = await telephone(page, context, suivi, testInfo)
    p = tel
    await ouvrirAtelier(p, cal.id)
    await p.getByRole('link', { name: 'Montrer au client' }).or(p.getByRole('button', { name: 'Montrer au client' })).first().click()
    await expect(p).toHaveURL(/\/client/, T)
    await p.waitForLoadState('load')
    await expect.poll(() => p.evaluate(() => !!window.__carteAtelier?.()).catch(() => false), { ...T, message: 'carte de la vue client' }).toBe(true)
    await images(p, 120)
    await stable(p)
    await attendreCarteImmobile(p)
    const cadre = await p.evaluate((sommets) => {
      const m = window.__carteAtelier()
      const r = m.getContainer().getBoundingClientRect()
      const px = sommets.map((s) => m.project(s))
      return { x0: r.left + Math.min(...px.map((q) => q.x)), x1: r.left + Math.max(...px.map((q) => q.x)), y0: r.top + Math.min(...px.map((q) => q.y)), y1: r.top + Math.max(...px.map((q) => q.y)), vue: [innerWidth, innerHeight], carte: [r.width, r.height], pitch: m.getPitch() }
    }, PAN_A)
    console.log(`[2165-MONTRER] ${J(cadre)}`)
    await capturer(p, 'ACAL2165-montrer-telephone')
    expect((cadre.x1 - cadre.x0) / cadre.vue[0], 'maison sur au moins 45 % de la largeur').toBeGreaterThanOrEqual(0.45)
    expect(cadre.x0, 'entière à gauche').toBeGreaterThanOrEqual(0)
    expect(cadre.x1, 'entière à droite').toBeLessThanOrEqual(cadre.vue[0])
    expect(cadre.y0).toBeGreaterThanOrEqual(0)
    expect(cadre.y1).toBeLessThanOrEqual(cadre.vue[1])
  } finally {
    await nettoyer(p, cal)
  }
})

// ═════════════════════════════ ACAL2052 / ACAL2035 — outils ═════════════════════════════
const ecrire = (nom, texte) => writeFileSync(join(RACINE, 'docs/audits/acceptation/ACAL/captures', `P81-${nom}`), texte)
const banc = (page) => poserBanc(page.request, {
  exemple: JSON.parse(readFileSync(join(RACINE, 'backend/django_core/apps/calepinage/contract_samples/roof_layout_v2.schema.json'), 'utf8')).exemple,
  variante: 'complet', delaiSimulationMs: 240_000,
})
const ouvrirSimple = async (page, id, q = '') => {
  await page.goto(`/calepinage/${id}${q}`)
  await expect(page.getByTestId('cal-barre-projet')).toBeVisible({ timeout: 240_000 })
  await expect(page.locator('#rp9-status')).not.toHaveText(/^Chargement/, { timeout: 240_000 })
}
/** Ouvre une étape du rail et attend qu'elle soit la courante, panneau « Avancé » refermé. */
const versEtape = async (page, cle) => {
  const bouton = page.getByTestId(`cal-etape-${cle}`)
  await page.getByRole('button', { name: 'Guidé', exact: true }).click()
  await expect(async () => {
    await bouton.click()
    await expect(bouton).toHaveAttribute('aria-current', 'step', { timeout: 3_000 })
  }).toPass({ timeout: 90_000 })
}
const lireApi = async (page, chemin) => lireJson(await page.request.get(`${CAL}/${chemin}`, T), chemin)
const conceptionPrete = (lead) => expect.poll(async () => (await py(`from apps.ventes.models import ConceptionLead
k = ConceptionLead.objects.filter(lead_id=${Number(lead)}, courante=True).order_by('-pk').first()
sortie({'n': k.pk if k else None})`)).n, { timeout: 300_000, intervals: [3000], message: 'conception du lead calculée' }).toBeTruthy()

async function genererDevis(page, calId, lead, suivi) {
  suivi.attendre(new RegExp(`/calepinages/${calId}/generer-devis/`), 409)
  await conceptionPrete(lead)
  await versEtape(page, 'documents')
  const bouton = page.getByTestId('cal-generer-devis')
  await expect(bouton).toBeEnabled({ timeout: 240_000 })
  const finale = page.waitForResponse(async (r) => {
    if (r.request().method() !== 'POST' || !r.url().includes(`/calepinages/${calId}/generer-devis/`)) return false
    return !(r.status() === 409 && ['simulation_en_cours', 'idempotency_en_cours'].includes((await r.json().catch(() => ({}))).code))
  }, { timeout: 300_000 })
  await bouton.click()
  const r = await finale
  const corps = await r.json().catch(() => ({}))
  expect(r.status(), `générer le devis → ${J(corps).slice(0, 700)}`).toBeLessThan(300)
  return corps.devis?.id ?? corps.devis ?? corps.id
}


// ═════════════════════════════ ACAL2035 ═════════════════════════════
etape('P81.ACAL2035-rapport', ['ACAL2035', 'ACAL1956', 'ACAL1755'], async ({ page, context, suivi }) => {
  test.setTimeout(1_200_000)
  await carteRefusee(context, suivi)
  simulationAutoAttendue(suivi)
  const b = await banc(page)
  const ecarts = []
  const noter = (ok, m) => { console.log(`[2035] ${ok ? 'ok' : 'ÉCART'} ${m}`); if (!ok) ecarts.push(m) }
  try {
    await ouvrirSimple(page, b.calId, '?mode=expert')
    const devisId = await genererDevis(page, b.calId, b.leadId, suivi)
    await py(`from apps.ventes.models import Devis
Devis.objects.filter(pk=${Number(devisId)}).update(statut='envoye')
sortie(1)`)
    const devisApi = async (id) => lireJson(await page.request.get(`${API_DJANGO}/ventes/devis/${id}/`, T), 'devis')
    const fige = (d) => J([d.reference, d.statut, d.version, d.total_ttc, d.lignes, d.etude_params])
    const resultat = () => lireApi(page, `calepinages/${b.calId}/resultat/`)
    let res = await resultat()
    console.log(`[2035] devis ${devisId} ; écart servi ${J(res.ecart_devis)} motif « ${res.ecart_devis_motif} »`)
    expect(res.ecart_devis, `écart servi (motif « ${res.ecart_devis_motif} »)`).toBeTruthy()
    const p50 = res.ecart_devis.p50_calepinage_kwh
    const rapport = async (nom) => {
      await ouvrirSimple(page, b.calId, '?mode=expert')
      await versEtape(page, 'documents')
      const bouton = page.getByTestId('cal-docs-telecharger-rapport_etude')
      await expect(bouton).toBeEnabled({ timeout: 120_000 })
      const attendu = page.waitForEvent('download', { timeout: 300_000 })
      await bouton.click()
      const octets = readFileSync(await (await attendu).path())
      expect(octets.subarray(0, 4).toString('latin1')).toBe('%PDF')
      const texte = plat(await textePdf(octets))
      ecrire(`${nom}.txt`, `${texte}\n`)
      await bouton.scrollIntoViewIfNeeded()
      await capturer(page, nom)
      const extraits = texte.match(/.{0,60}(Production retenue|Production simul|Deux chiffres).{0,200}/gi)
      console.log(`[2035] ${nom} : ${J(extraits)}`)
      return { texte, extraits: J(extraits) }
    }
    const ecran = async (nom) => {
      await ouvrirSimple(page, b.calId, '?mode=expert')
      await versEtape(page, 'resultats')
      const zone = page.locator('[data-zone="production-devis"], [data-zone="production-conception"]').first()
      await expect(zone).toBeVisible(T)
      await zone.scrollIntoViewIfNeeded()
      const vu = { chiffre: await zone.getAttribute('data-chiffre'), texte: plat(await page.locator('[data-zone="production-devis"], [data-zone="production-conception"]').allInnerTexts().then((t) => t.join(' | '))) }
      console.log(`[2035] ${nom} : ${J(vu)}`)
      await capturer(page, nom)
      return vu
    }
    // Cas 1 (naturel) : le devis reprend la simulation du calepinage ⇒ productions égales, UN seul chiffre.
    noter(res.ecart_devis.ecart_pct === 0, `productions égales (écart ${res.ecart_devis.ecart_pct} %)`)
    const e1 = await ecran('ACAL2035-resultats-un-seul')
    noter(e1.chiffre === 'un-seul', `Résultats, productions égales : un seul chiffre (data-chiffre=${e1.chiffre})`)
    const r1 = await rapport('ACAL2035-rapport-un-seul')
    noter(!/Production retenue par le devis|Deux chiffres/.test(r1.texte), 'rapport, productions égales : un seul chiffre')
    // Cas 2 : deux productions (la production du devis envoyé est posée à +8 % dans la pile, comme le rejeu C7.2150).
    const poses = await py(`from apps.ventes.models import Devis
d = Devis.objects.get(pk=${Number(devisId)})
ep = dict(d.etude_params or {})
vu = []
for cle in ('etude_horaire', 'etude_horaire_sans'):
    bloc = ep.get(cle)
    if isinstance(bloc, dict) and isinstance(bloc.get('annuel'), dict) and 'production_kwh' in bloc['annuel']:
        bloc['annuel']['production_kwh'] = ${Math.round(p50 * 1.08)}
        vu.append(cle)
Devis.objects.filter(pk=d.pk).update(etude_params=ep)
sortie(vu)`)
    console.log(`[2035] production du devis posée à ${Math.round(p50 * 1.08)} sur ${J(poses)}`)
    const avant = await devisApi(devisId)
    const e2 = await ecran('ACAL2035-resultats-deux')
    noter(e2.chiffre === 'deux', `Résultats : deux chiffres (data-chiffre=${e2.chiffre})`)
    const r2 = await rapport('ACAL2035-rapport-deux')
    noter(/Production retenue par le devis/.test(r2.texte), 'rapport : « Production retenue par le devis »')
    // titre de la ligne de simulation : « Production la première année » depuis ACAL2058 (D-ACAL-219)
    const nb = (n) => new Intl.NumberFormat('fr-FR').format(n).replace(/\s/g, '\\s?')
    noter(new RegExp(`Production la première année \\(kWh/an\\) ${nb(p50)}`).test(r2.texte), 'rapport : la simulation est nommée avec son chiffre')
    noter(new RegExp(`déjà remise au client \\(kWh/an\\) ${nb(Math.round(p50 * 1.08))}`).test(r2.texte), 'rapport : le devis remis est nommé avec son chiffre')
    noter(/Deux chiffres :/.test(r2.texte), 'rapport : la raison de l’écart est écrite')
    const r2bis = await rapport('ACAL2035-rapport-relu')
    noter(r2bis.extraits === r2.extraits, `rapport régénéré après rechargement : mêmes productions`)
    // La proposition du devis envoyé (rendue par le moteur de devis).
    const prop = await page.request.get(`${API_DJANGO}/ventes/devis/${devisId}/proposal/`, { timeout: 120_000 })
    console.log(`[2035] proposition → ${prop.status()} ${prop.headers()['content-type']}`)
    if (prop.ok()) {
      const t = plat(await textePdf(await prop.body()))
      ecrire('ACAL2035-proposition.txt', `${t}\n`)
      const lu = (n) => t.replace(/\s/g, '').includes(String(n))
      noter(lu(Math.round(p50 * 1.08)), 'proposition : le chiffre du devis')
      noter(lu(p50), 'proposition : nomme l’autre chiffre (simulation) et la raison')
      console.log(`[2035] proposition, productions : ${J(t.match(/.{0,100}(kWh\/an|calepinage|simul[ée]e|Production).{0,120}/g)?.slice(0, 10))}`)
    }
    // « Réviser le devis ».
    await ecran('ACAL2035-avant-reviser')
    const reviser = page.getByTestId('cal-reviser-devis-ecart').first()
    await expect(reviser).toBeVisible(T)
    await reviser.click()
    await expect(page).toHaveURL(/\/ventes\/devis\/\d+/, T)
    const nouveau = Number(page.url().match(/\/ventes\/devis\/(\d+)/)[1])
    await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {})
    await stable(page)
    console.log(`[2035] après le clic : ${page.url()}`)
    await capturer(page, 'ACAL2035-version-suivante')
    const v2 = await devisApi(nouveau)
    console.log(`[2035] révision ${nouveau} ${v2.reference} statut ${v2.statut} version ${v2.version} (avant ${avant.version})`)
    noter(nouveau !== devisId && v2.statut === 'brouillon' && Number(v2.version) > Number(avant.version), 'version suivante créée en brouillon')
    noter(fige(await devisApi(devisId)) === fige(avant), 'devis envoyé identique avant / après')
    const r4 = await rapport('ACAL2035-rapport-apres-revision')
    console.log(`[2035] après révision : ${r4.extraits}`)
    expect(ecarts).toEqual([])
  } finally {
    await nettoyer(page, { lead: b.leadId })
  }
})

})

test.describe('tablette et rejeux (reprise du lot 18)', () => {
// Preuves en direct ACAL, lane « cloud8-L » — base du lot 75 (parcours P75.*).
//   ACAL2170 « Mois par mois » entier à 1440 × 900 (Résultats Guidé, simulation réelle de la pile)
//   ACAL2173 liste : 50 lignes en moins de 5 s sans calcul en file ; ancienne simulation jugée par le calcul actuel
// La série PVGIS de la pile est bouchonnée : aucun CHIFFRE de production n'est jugé, seulement phrases et états.
// Jamais d'`expect.soft` : les écarts sont collectés puis affirmés en fin d'étape.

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
  await page.screenshot({ path: join(CAPTURES, `P81-${nom}.png`), ...options })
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

// ── Données (préfixe cloud8-L) ───────────────────────────────────────────────
async function calepinageAvec(tag, layout) {
  const m = uniq('c8h')
  return py(`import json
from decimal import Decimal as D
from apps.crm.models import Lead
from apps.calepinage.models import Calepinage
from apps.ventes.domain.geometrie import layout_hash
co = ${SOC}
lead = Lead.objects.create(company=co, nom='cloud8-L ${tag} ${m}', ville='Casablanca', type_installation='residentiel', facture_hiver=D('3000'))
lay = json.loads(${J(J(layout))})
c = Calepinage.objects.create(company=co, lead_id=lead.pk, titre='cloud8-L ${tag} ${m}', roof_layout=lay, layout_hash=layout_hash(lay))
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




const aNettoyer = []
test.afterAll(async () => { if (aNettoyer.length) await nettoyer(...aNettoyer).catch(() => undefined) })



let lot2173 = null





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
    await stable(p)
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
    console.log(`[cloud8-L] premier chargement annulé (ERR_ABORTED), repris une fois`)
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


test.describe('tablette 1180 × 820 tactile', () => {
  test.use({ viewport: { width: 1180, height: 820 }, hasTouch: true })

  etape('P81.ACAL1312-tablette', ['ACAL1312', 'ACAL1835'], async ({ page, context, suivi }) => {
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
      await stable(page)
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
const RETRAITS_RIVE = { retraits_par_arete: [{ type: 'rive', retrait_m: 0.8, source: 'cloud8-L rejeu ACAL1504' }] }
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
  await stable(page)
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

etape('P81.ACAL2088-retraits', ['ACAL2088'], async ({ page, context, suivi }) => {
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
    await stable(page)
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

etape('P81.ACAL2088-report', ['ACAL2088'], async ({ page, context, suivi }) => {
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
    await stable(page)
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
  await stable(page)
  await page.evaluate(() => window.scrollTo(0, 0))
  await capture(page, 'ACAL2088-554-apres')
  await enregistrerAtelier(page, cal.id)
  const apres = resumePans(await lireDocument(cal.id))
  console.log(`[ACAL554] AVANT ${J(origine)}\n[ACAL554] APRÈS ${J(apres)}`)
  for (const p of apres.slice(1)) {
    for (const cle of ['type', 'pente', 'face', 'module']) if (p[cle] !== apres[0][cle]) ecarts.push(`554 ${p.id} ${cle} non copié : ${p[cle]} ≠ ${apres[0][cle]}`)
  }
  await page.getByRole('button', { name: 'Annuler la dernière action' }).first().click()
  await stable(page)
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
  await stable(page)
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
  await stable(page)
  const pivot = await lire574()
  console.log(`[ACAL574] pivoter ${J(pivot)}`)
  if (!/pan existant/.test(`${pivot.erreur} ${pivot.statut}`)) ecarts.push(`574 pivot sans motif : ${J(pivot)}`)
  const curseur = page.locator('#rp9-pitch-range')
  if (await curseur.isVisible()) await curseur.fill('30')
  else {
    console.log('[ACAL574] curseur de pente masqué (pan plat) : puce d’inclinaison 15° à la place')
    await page.getByRole('button', { name: '15°', exact: true }).first().click()
  }
  await stable(page)
  const pente = await lire574()
  console.log(`[ACAL574] pente ${J(pente)}`)
  if (pente.pente !== depart.pente) ecarts.push(`574 pente appliquée : ${depart.pente} → ${pente.pente}`)
  const plat = page.locator('[data-rooftype="flat"]').first()
  const enPente = page.locator('[data-rooftype="pitched"]').first()
  const typeAvant = `${await plat.getAttribute('aria-pressed')}/${await enPente.getAttribute('aria-pressed')}`
  const cible = (await plat.getAttribute('aria-pressed')) === 'true' ? enPente : plat
  if (await cible.isVisible()) await cible.click()
  await stable(page)
  const typeApres = `${await plat.getAttribute('aria-pressed')}/${await enPente.getAttribute('aria-pressed')}`
  console.log(`[ACAL574] type de toit plat/pente ${typeAvant} → ${typeApres} ; ${J(await lire574())}`)
  if (typeApres !== typeAvant) ecarts.push(`574 type de toit changé sur un pan existant : ${typeAvant} → ${typeApres}`)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.locator('#rp9-pan-largeur').fill('5')
  await page.locator('#rp9-pan-coter').click()
  await stable(page)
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

etape('P81.ACAL2088-soleil', ['ACAL2088'], async ({ page, context, suivi }) => {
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
  await stable(page)
  const sans = await zone()
  await capture(page, 'ACAL2088-1408-sans')
  await bascule.click()
  await expect(bascule).toHaveAttribute('aria-pressed', 'true', T)
  await stable(page)
  const avec = await zone()
  console.log(`[ACAL1408] après ${await etat()}`)
  await capture(page, 'ACAL2088-1408-avec')
  if (sans.equals(avec)) ecarts.push('1408 : la bascule ne change rien à l’image de la carte')
  for (const saison of ['Été', 'Hiver']) {
    const b = page.getByTestId('cal-carte-soleil').getByRole('button', { name: saison, exact: true })
      .or(page.getByTestId('cal-carte-soleil').getByRole('radio', { name: saison, exact: true })).first()
    if (!(await b.isVisible().catch(() => false))) { ecarts.push(`1515 : bouton ${saison} absent`); continue }
    await b.click()
    await stable(page)
    console.log(`[ACAL1515] ${saison} : bascule ${await etat()}`)
    await capture(page, `ACAL2088-1515-${saison === 'Été' ? 'ete' : 'hiver'}`)
    if ((await bascule.getAttribute('aria-pressed')) !== 'true') ecarts.push(`1515 : ${saison} éteint la teinte`)
  }
  await bascule.click()
  await expect(bascule).toHaveAttribute('aria-pressed', 'false', T)
  await stable(page)
  await capture(page, 'ACAL2088-1408-retire')
  expect(ecarts).toEqual([])
})

etape('P81.ACAL2088-cadrage', ['ACAL2088'], async ({ page, context, suivi }) => {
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
  await stable(page)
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
  await stable(page)
  // Le geste de la tâche : un toit TRACÉ à 450 px, quatre coins puis « Terminer le tracé ».
  await page.evaluate(() => new Promise((resolve) => {
    const c = window.__cartes440.filter((m) => m.getContainer()?.isConnected && m.getContainer().id === 'rp9-map').pop()
    c.jumpTo({ zoom: 20, pitch: 0, bearing: 0 })
    c.once('idle', () => resolve())
    c.triggerRepaint()
  }))
  const boite = await page.locator('#rp9-map').boundingBox()
  const cx = boite.x + boite.width / 2
  const cy = boite.y + boite.height / 2
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    await page.mouse.click(cx + sx * 225, cy + sy * 150)
    await stable(page)
  }
  console.log(`[ACAL1422] Guidé avant fermeture : mesure ${J(await mesurer())}`)
  await page.locator('#rp9-finish').click()
  await stable(page)
  const g = await mesurer()
  console.log(`[ACAL1422] Guidé tracé 450 px puis « Terminer le tracé » : statut « ${await texteDe(page, '#rp9-status')} » ; mesure ${J(g)}`)
  if (!g || g.toit < 0.4 * g.carte || g.pente > 1) ecarts.push(`1422 Guidé : toit ${g?.toit} px sur carte ${g?.carte} px, inclinaison ${g?.pente}`)
  await capture(page, 'ACAL2088-1422-guide')
  expect(ecarts).toEqual([])
})

etape('P81.ACAL2088-toit-sombre', ['ACAL2088'], async ({ page, context, suivi }) => {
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
  await stable(page)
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

})
