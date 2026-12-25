// Acceptation en direct — groupe ACAL, quinzième lot : preuves à l'écran de tâches construites au lot 69.
//  • ACAL2150 : un écart devis arrondi à 0,0 % ne porte aucune mention d'écart ;
//  • ACAL2163 / ACAL1917 : les deux cartes chiffrées de l'étape Panneaux à l'ouverture et au rechargement ;
//  • ACAL2146 : « Mettre à jour » un devis envoyé crée une version 2, l'envoyé ne bouge pas ;
//  • ACAL2152 : aucun mot d'insistance en majuscules dans les textes servis.
// Données propres (préfixe « cloud8-E »). PVGIS est bouchonné côté serveur : on n'asserte que des écrans, des phrases,
// des états et des égalités entre écrans. Les réglages météo de la société sont posés s'ils manquent et laissés.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, expect } from '@playwright/test'
import { groupe } from './_oracles.js'
import { py, fermerDjangoApresTout } from './_django.js'
import { RACINE } from './_enregistrement.js'
import { stable } from './_etats.js'
import { API_DJANGO, assurerSessionPage, lireJson, textePdf } from '../helpers.js'

const etape = groupe('ACAL', ['ACAL2150', 'ACAL2163', 'ACAL2146', 'ACAL1917', 'ACAL2152'])
fermerDjangoApresTout()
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
lead = Lead.objects.create(company=co, nom='cloud8-E ${tag} ${m}', ville='Casablanca', type_installation='residentiel',
    raccordement='triphase', facture_hiver=D('3000'), facture_ete=D('2400'), ete_differente=True, telephone='0600000000')
lay = json.loads(${J(J(layout))})
c = Calepinage.objects.create(company=co, lead_id=lead.pk, titre='cloud8-E ${tag} ${m}', roof_layout=lay, layout_hash=layout_hash(lay))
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
        sim[cle] = {'valeur': val, 'source': 'societe', 'reference': 'cloud8-E'}
ParametresCalepinage.objects.filter(pk=p.pk).update(simulation=sim)
sortie(1)`)

async function unEssai(request, id) {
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
  return job
}
async function simuler(request, id) {
  // Échec transitoire (verrous entre la simulation de fond et l'écriture du devis, pile chargée) : relancée, et dite.
  let job
  let essai = 0
  await expect.poll(async () => {
    essai += 1
    job = await unEssai(request, id)
    const transitoire = job.statut === 'failed' && essai < 3 && /erreur inattendue du serveur/.test(job.message_erreur ?? '')
    if (transitoire) console.log(`[simulation] ${id} : échec serveur à l'essai ${essai}, relancée`)
    return transitoire
  }, { timeout: 1_500_000, intervals: [20_000] }).toBe(false)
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

etape('C7.2150', ['ACAL2150'], async ({ page, context, suivi }) => {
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
    const texte = await relever('ACAL2150-ecran-zero')
    expect(texte).toContain('identique à l’étude technique')
    expect(texte, 'aucune mention d’écart à l’écran (Résultats)').not.toMatch(FAUSSE_MENTION)
    expect(await economie('ACAL2150-economie-zero'), 'aucune mention d’écart (Économie)').not.toMatch(FAUSSE_MENTION)

    // Contre-cas : un devis dont la production diffère affiche l'écart et sa mention.
    await poserProduction(Math.round(p50 * 1.08))
    res = await resultat(page.request, cal.id)
    console.log(`[2150] contre-cas servi : ${J(res.ecart_devis)}`)
    expect(res.ecart_devis.ecart_pct).not.toBe(0)
    expect(res.ecart_devis.mention).toContain('Deux chiffres')
    const autre = await relever('ACAL2150-ecran-contre-cas')
    const eco = await economie('ACAL2150-economie-contre-cas')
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
    ecrireTexte('ACAL2150-rapport.txt', `${pdf}\n`)
    await capturer(page, 'ACAL2150-documents', bouton)
    console.log(`[2150 rapport] ${J(pdf.match(/.{0,100}(devis|écart).{0,120}/gi)?.slice(0, 12))}`)
    expect(pdf, 'rapport : aucune mention d’écart').not.toMatch(/Deux chiffres|écart (de )?[-+−]?0([,.]0+)?\s*%/i)
  } finally {
    await nettoyer(page, cal)
  }
})

// ──────────────────────── ACAL2163 / ACAL1917 ───────────────────────
const carteFacture = (page) => page.getByTestId('cal-panneaux-option-facture')
const carteMax = (page) => page.getByTestId('cal-panneaux-option-max')
// Trois lectures indépendantes de l'ordre : la carte écrit la part avant ou après les panneaux selon le cas.
const CHIFFRES = [/(\d+) panneaux/, /(\d+(?:\s\d{3})*,\d+) kWc/, /≈\s*(\d+)\s*%\s*de la consommation/]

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
    const [n, kwc, part] = CHIFFRES.map((m) => texte.match(m)?.[1])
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

etape('C7.1917', ['ACAL1917'], async ({ page, context, suivi }) => {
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
    // La part se maintient-elle ? Simulation à jour, puis les deux cartes lues jusqu'à ne plus bouger.
    await attendreSimulation(page.request, cal.id)
    const lu = await stable(async () => `facture « ${aplat(await carteFacture(page).innerText())} » ; max « ${aplat(await carteMax(page).innerText())} »`, { pas: 5000 })
    console.log(`[1917] après rechargement « Le plus » : ${J(lu)}`)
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

etape('C7.2163', ['ACAL2163'], async ({ page, context, suivi }) => {
  await carteRefusee(context, suivi)
  const cal = await calepinageAvec('2163', docPentu())
  try {
    await designerMateriel(cal.id)
    await poserReglages()
    await ouvrirPanneaux(page, cal.id)
    await expect(carteFacture(page)).toContainText(/panneaux/, { timeout: 240_000 })
    await carteFacture(page).click()
    await retirer(page, 2)
    await enregistrer(page, cal.id)
    await attendreSimulation(page.request, cal.id)
    await ouvrirPanneaux(page, cal.id)
    const ouverture = await deuxCartes(page, '2163 ouverture (pose d’une autre taille)')
    const posee = page.locator('[data-zone="pose-actuelle"], [data-zone="pose-posee"]')
    const actuelle = aplat((await posee.allInnerTexts()).join(' | '))
    console.log(`[2163] pose enregistrée dite : « ${actuelle} »`)
    await capturer(page, 'ACAL2163-ouverture', carteMax(page))
    await page.reload()
    await ouvrirPanneaux(page, cal.id)
    const recharge = await deuxCartes(page, '2163 rechargé')
    await capturer(page, 'ACAL2163-recharge', carteMax(page))
    expect(recharge).toEqual(ouverture)
    const nPose = Number(actuelle.match(/(\d+) panneaux/)?.[1])
    expect(nPose, 'la pose enregistrée est d’une autre taille que la carte facture').not.toBe(ouverture.facture[0])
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

etape('C7.2146', ['ACAL2146'], async ({ page, context, suivi }) => {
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
    const r = await page.request.post(`${CAL}/calepinages/${cal.id}/publier-devis/`, { ...T, headers: csrf ? { 'X-CSRFToken': csrf } : {}, data: {} })
    console.log(`[2146 signé] publier-devis → ${r.status()} ${(await r.text()).slice(0, 300)}`)
    expect(r.status()).toBeGreaterThanOrEqual(400)
    expect(await devisEnBase(v2), 'le devis signé ne bouge pas').toEqual(signe)
    expect(ecarts).toEqual([])
  } finally {
    await nettoyer(page, cal)
  }
})

// L'assistant (mêmes services, route que son relais appelle) : même réponse que l'écran.
etape('C7.2146-assistant', ['ACAL2146'], async ({ page, context, suivi }) => {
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
etape('C7.2146-V3', ['ACAL2146'], async ({ page, context, suivi }) => {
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

function insistances(texte) {
  return [...texte.matchAll(INSISTANCE)].map((m) => texte.slice(Math.max(0, m.index - 60), m.index + 60))
}

async function toutDeplier(zone) {
  for (const resume of await zone.locator('details:not([open]) > summary').all()) {
    if (await resume.isVisible().catch(() => false)) await resume.click().catch(() => {})
  }
}

etape('C7.2152', ['ACAL2152'], async ({ page, context, suivi }) => {
  await carteRefusee(context, suivi)
  const cal = await calepinageAvec('2152', docSud(8))
  const m = marque()
  let produits = null
  try {
    // Le lead demande une installation AVEC batterie : sinon le dossier retient « sans » et écarte les batteries du devis.
    await py(`from apps.crm.models import Lead
Lead.objects.filter(pk=${Number(cal.lead)}).update(batterie_souhaitee='avec')
sortie(1)`)
    // Onduleur HYBRIDE désigné : avec un onduleur réseau, la conception retient « sans » et écarte les batteries.
    await designerMateriel(cal.id, { hybride: true })
    await poserReglages()
    // Deux batteries de fiches différentes sur le devis lié : la simulation les lit comme deux groupes.
    produits = await py(`from decimal import Decimal as D
from apps.stock.models import FicheTechnique, Produit
from apps.ventes.models import Devis, LigneDevis
from apps.calepinage.models import Calepinage
from apps.stock.selectors import produits_par_type_fiche_qs
co = U.objects.get(username='demo_admin').company
modele = produits_par_type_fiche_qs(co, 'batterie').exclude(nom__startswith='cloud').first()
ids = []
for cle, cap in (('A', 5.0), ('B', 10.0)):
    p = Produit.objects.create(company=co, nom='cloud8-E Batterie %s ${m}' % cle, sku='C8E%s-${m}' % cle, prix_achat=D('999'), prix_vente=D('1500'), quantite_stock=50)
    f = FicheTechnique.objects.filter(produit=modele).first() if modele else None
    if f is None:
        f = FicheTechnique(type_fiche='batterie')
    f.pk = None; f.id = None; f.company = co; f.produit = p
    f.bat_capacite_utile_kwh = cap; f.bat_rendement_ar_pct = 92.0
    f.save()
    ids.append(p.pk)
sortie({'ids': ids, 'modele': modele.nom if modele else None})`)
    await ouvrir(page, cal.id)
    const devisId = await genererDevis(page, cal, suivi)
    const lignes = await py(`from decimal import Decimal as D
from apps.ventes.models import Devis, LigneDevis
from apps.stock.models import Produit
d = Devis.objects.get(pk=${Number(devisId)})
for l in d.lignes.all():
    if l.produit_id and 'atterie' in (l.designation or ''):
        l.delete()
for p in Produit.objects.filter(pk__in=${J(produits.ids)}):
    LigneDevis.objects.create(devis=d, produit=p, designation=p.nom, quantite=D('1'), prix_unitaire=p.prix_vente)
sortie([l.designation for l in d.lignes.all()])`)
    console.log(`[2152] lignes du devis : ${J(lignes)} ; fiche modèle ${produits.modele}`)
    const res = await simuler(page.request, cal.id)
    const diag = await py(`from apps.calepinage.models import Calepinage
from apps.calepinage.services import batterie_du_dossier as B
c = Calepinage.objects.get(pk=${Number(cal.id)})
devis, lignes = B.devis_et_lignes(c)
from apps.ventes.models import ConceptionLead
rows = list(ConceptionLead.objects.filter(lead_id=c.lead_id).values_list('version','courante','etat','option_retenue','calepinage_id'))
lay = c.roof_layout or {}
sortie({'rows': rows, 'scenario': lay.get('scenario'), 'source': lay.get('scenarioSource'), 'devis': getattr(devis, 'reference', None), 'devis_id': c.devis_id, 'option': B._option_du_dossier(c, c.roof_layout), 'elements': [(l.get('element'), l.get('variante'), l.get('designation')) for l in lignes]})`)
    console.log(`[2152] dossier batterie : ${J(diag)}`)
    console.log(`[2152] batterie servie : ${J(res.batterie ?? res.blocs?.batterie).slice(0, 900)}`)

    const releves = {}
    // Résultats (détail des pertes), en Expert.
    await ouvrir(page, cal.id)
    await page.getByTestId('cal-etape-resultats').click()
    const zr = page.locator('[data-zone="etape-resultats"]')
    await expect(zr).toContainText(/pertes/i, T)
    // La cascade complète (une ligne et son motif par étape) : c'est elle, « la chaîne de pertes ».
    const cascade = page.getByRole('button', { name: /^Voir les \d+ étapes$/ })
    await cascade.click()
    await expect(page.getByRole('button', { name: /^Masquer les étapes$/ })).toBeVisible(T)
    await toutDeplier(zr)
    releves.resultats = await page.locator('body').innerText()
    await capturer(page, 'ACAL2152-resultats')
    // Électrique : chacun de ses onglets.
    await page.getByTestId('cal-etape-electrique').click()
    await page.waitForLoadState('networkidle').catch(() => {})
    await toutDeplier(page.locator('body'))
    releves.electrique = await page.locator('body').innerText()
    await capturer(page, 'ACAL2152-electrique')
    // Batterie (Expert) : l'avertissement à plusieurs groupes.
    await ouvrir(page, cal.id, 'batterie', { expert: true })
    const avert = page.getByTestId('calx14-batterie-avertissements')
    await expect(avert, 'avertissements de la batterie à l’écran').toBeVisible(T)
    // Seul le texte servi des avertissements : le reste de l'écran a des titres mis en
    // capitales par la feuille de style, qui ne sont pas des mots d'insistance servis.
    releves.batterie = await avert.innerText()
    await capturer(page, 'ACAL2152-batterie', avert)
    ecrireTexte('ACAL2152-textes.txt', Object.entries(releves).map(([k, v]) => `===== ${k}\n${v}`).join('\n'))
    console.log(`[2152] avertissement : « ${aplat(await avert.innerText())} »`)
    const fautes = Object.fromEntries(Object.entries(releves).map(([k, v]) => [k, insistances(aplat(v))]))
    console.log(`[2152] insistances : ${J(fautes)}`)
    expect(aplat(await avert.innerText())).toContain('Plusieurs groupes de batteries')
    expect(fautes, 'aucun mot d’insistance en majuscules à l’écran').toEqual({ resultats: [], electrique: [], batterie: [] })
  } finally {
    await nettoyer(page, cal)
    if (produits) {
      await py(`from apps.stock.models import FicheTechnique, Produit
try:
    FicheTechnique.objects.filter(produit_id__in=${J(produits.ids)}).delete()
    Produit.objects.filter(pk__in=${J(produits.ids)}).delete()
except Exception as e:
    print('nettoyage : %s' % e)
sortie(1)`)
    }
  }
})
