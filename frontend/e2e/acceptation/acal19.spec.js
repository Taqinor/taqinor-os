// Preuves en direct ACAL, lane « cloud8-I » (parcours P76.*) : résultat incomplet, verdict électrique « à
// compléter », fenêtres de batterie, optimisation pour un mois, comparaison pompage direct / réservoir.
// La série PVGIS de la pile est bouchonnée : aucun CHIFFRE de production n'est jugé, seulement phrases et états.
// Jamais d'`expect.soft` : les constats sont journalisés ([P76 …]) puis les clauses affirmées.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { API_DJANGO, assurerSessionPage, lireJson, uniq } from '../helpers.js'
import { groupe } from './_oracles.js'
import { RACINE } from './_enregistrement.js'
import { py, fermerDjangoApresTout } from './_django.js'

const etape = groupe('ACAL', ['ACAL700', 'ACAL935', 'ACAL792', 'ACAL813', 'ACAL815'])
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
  await page.screenshot({ path: join(CAPTURES, `P76-${nom}.png`), ...options })
}
const noter = (titre, valeur) => console.log(`[P76 ${titre}] ${typeof valeur === 'string' ? valeur : J(valeur)}`)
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

// ── Données (préfixe cloud8-I) ───────────────────────────────────────────────
async function calepinageAvec(tag, layout) {
  const m = uniq('c8i')
  const cal = await py(`import json
from decimal import Decimal as D
from apps.crm.models import Lead
from apps.calepinage.models import Calepinage
from apps.ventes.domain.geometrie import layout_hash
co = ${SOC}
lead = Lead.objects.create(company=co, nom='cloud8-I ${tag} ${m}', ville='Casablanca', type_installation='residentiel', facture_hiver=D('3000'))
lay = json.loads(${J(J(layout))})
c = Calepinage.objects.create(company=co, lead_id=lead.pk, titre='cloud8-I ${tag} ${m}', roof_layout=lay, layout_hash=layout_hash(lay))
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
            sim[cle] = {'valeur': val, 'source': 'societe', 'reference': 'cloud8-I'}
            poses.append(cle)
    p.simulation = sim
    p.save(update_fields=['simulation'])
sortie({'avant': avant, 'apres': essai() if avant else None, 'poses': poses})`)
  if (r.avant) noter('simulation', r)
  if (r.avant && r.apres) throw new Error(`simulation REFUSÉE : ${r.apres}`)
}

async function calepinageSimule(tag, materiel = {}) {
  const cal = await calepinageAvec(tag, docSud(8))
  await designerMateriel(cal.id, materiel)
  await simuler(cal.id)
  return cal
}

/** Carte refusée (réseau sortant fermé) : fond de repli, comme acal18. */
async function carteRefusee(context, suivi) {
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    const reelle = await route.fetch()
    const corps = await reelle.json()
    corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-c8i', mapboxToken: null }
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
const texte = async (loc) => (await loc.innerText()).replace(/\s+/g, ' ').trim()

// ════════════════════════════════════════════════════════════════════════════
// ACAL700 — résultat incomplet : un plafond, pas un résultat.
// ════════════════════════════════════════════════════════════════════════════
etape('P76.resultat-incomplet', ['ACAL700'], async ({ page, context, suivi }) => {
  await page.setViewportSize(BUREAU)
  await carteRefusee(context, suivi)
  // Incomplet RÉEL : copie du panneau du catalogue sans coefficient γ Pmax (la chaleur reste au socle).
  const moduleSansGamma = await py(`from apps.stock.models import Produit, FicheTechnique
from apps.stock.selectors_fiche_technique import produits_modules_qs
co = ${SOC}
p = next(p for p in sorted(produits_modules_qs(co), key=lambda x: x.pk) if not p.nom.lower().startswith('cloud'))
fiches = list(FicheTechnique.objects.filter(produit_id=p.pk))
p.pk = None
p.id = None
p._state.adding = True
p.nom = 'cloud8-I panneau sans gamma ${uniq('x')}'
if getattr(p, 'sku', None):
    p.sku = 'c8i-${uniq('g')}'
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
  const servi = await lireJson(await page.request.get(`${CAL}/calepinages/${cal.id}/resultat/`, T), 'resultat')
  const total = servi.production.total
  const aRenseigner = servi.cascade?.a_renseigner
  noter('700 total servi', total)
  noter('700 a_renseigner servi', aRenseigner)
  expect(total.complete, 'le calepinage de preuve doit être incomplet').not.toBe(true)

  await ouvrir(page, cal.id, 'onglet=production')
  const carte = page.getByTestId('acal700-incomplet')
  await expect(carte).toBeVisible(T)
  await carte.scrollIntoViewIfNeeded()
  const etiquette = await texte(page.getByTestId('acal700-etiquette'))
  const phrase = await texte(page.getByTestId('acal700-plafond'))
  const valeur = await texte(page.getByTestId('acal700-valeur'))
  noter('700 étiquette | valeur | phrase', [etiquette, valeur, phrase])
  noter('700 carte entière', await texte(carte))
  expect(etiquette.toLowerCase()).toContain('au plus')
  const n = total.socle_manquant?.length
  expect(phrase).toBe(`C'est un plafond : ${n} ${n > 1 ? 'pertes manquantes' : 'perte manquante'}. Le chiffre réel sera plus bas.`)
  // Aucun chiffre sans « au plus » : la valeur n'apparaît que sous l'étiquette, et le héros ne la redit pas seule.
  expect(await texte(carte)).not.toMatch(/P90|P75/)
  await expect(page.getByTestId('acal1833-absent-indice')).toContainText("S'affiche dès que le résultat est complet.")
  await expect(page.getByTestId('acal1833-absent-annees')).toContainText("S'affiche dès que le résultat est complet.")
  await expect(page.getByTestId('acal700-sur')).toContainText('Ce qui est déjà sûr')
  await expect(page.getByTestId('acal700-liste')).toContainText('Pour un résultat complet')
  const lignes = page.getByTestId('acal700-ligne')
  expect(await lignes.count()).toBeGreaterThan(0)
  expect(await lignes.count()).toBe(await page.getByTestId('acal700-renseigner').count())
  noter('700 lignes', await lignes.allInnerTexts())
  const hauteurs = []
  for (const b of await page.getByTestId('acal700-renseigner').all()) hauteurs.push(Math.round((await b.boundingBox()).height))
  noter('700 démarrage', await texte(page.getByTestId('acal700-demarrage')))
  noter('700 valeurs chiffrées P90 sur la page', await page.getByTestId('cal-onglet-panneau').innerText()
    .then((t) => t.split('\n').filter((l) => /P90|P75|performance|PR\b|9 fois sur 10/i.test(l))))
  const lienReglages = await page.getByTestId('acal700-lien-reglages').getAttribute('href')
  expect(lienReglages).toMatch(/^\/calepinage\/reglages/)
  await capture(page, 'ACAL700-bureau', { fullPage: true })
  await carte.screenshot({ path: join(CAPTURES, 'P76-ACAL700-carte.png') })

  await page.setViewportSize(TELEPHONE)
  await expect(carte).toBeVisible()
  await carte.screenshot({ path: join(CAPTURES, 'P76-ACAL700-telephone.png') })
  await page.setViewportSize(BUREAU)

  // « Renseigner » ouvre le champ : le premier bouton mène à un écran où un champ est désigné.
  const bouton = page.getByTestId('acal700-renseigner').first()
  const href = await bouton.getAttribute('href')
  await bouton.click()
  await page.waitForLoadState('networkidle')
  const foyer = await page.evaluate(() => {
    const e = document.activeElement
    return e ? `${e.tagName} id=${e.id} name=${e.getAttribute('name')} libellé=${e.labels?.[0]?.innerText ?? e.getAttribute('aria-label')}` : null
  })
  noter('700 Renseigner', { href, url: page.url().replace(/^https?:\/\/[^/]+/, ''), foyer })
  await capture(page, 'ACAL700-renseigner')
  expect(page.url()).toContain(href.split('?')[0])

  // « Après saisie et nouveau calcul l'écran complet apparaît » : saisie par la fiche ouverte, même calepinage.
  const gamma = page.locator('#pf-ft-tcpmax')
  await gamma.scrollIntoViewIfNeeded()
  await gamma.fill('-0.29')
  await page.getByRole('dialog').getByRole('button', { name: 'Mettre à jour' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0, T)
  await simuler(cal.id)
  const apres = await lireJson(await page.request.get(`${CAL}/calepinages/${cal.id}/resultat/`, T), 'resultat')
  noter('700 total après saisie', apres.production.total)
  expect(apres.production.total.complete).toBe(true)
  await ouvrir(page, cal.id, 'onglet=production')
  await expect(page.getByTestId('cal-onglet-panneau').getByText('Mois par mois')).toBeVisible(T)
  await expect(page.getByTestId('acal700-incomplet')).toHaveCount(0)
  await capture(page, 'ACAL700-apres-saisie')

  await page.goto(lienReglages)
  await page.waitForLoadState('networkidle')
  await capture(page, 'ACAL700-demarrage-rapide')
  noter('700 lien réglages', { lienReglages, titre: await page.locator('h1, h2').first().innerText() })

  // Périmé : le document change après la simulation, la carte disparaît.
  await py(`from apps.calepinage.models import Calepinage
from apps.ventes.domain.geometrie import layout_hash
c = Calepinage.objects.get(pk=${Number(cal.id)})
lay = c.roof_layout
lay['zones'][0]['geometry']['count'] = 6
c.roof_layout, c.layout_hash = lay, layout_hash(lay)
c.save(update_fields=['roof_layout', 'layout_hash'])
sortie(1)`)
  await ouvrir(page, cal.id, 'onglet=production')
  await expect(page.getByTestId('cal-onglet-panneau').getByText('Calcul à refaire')).toBeVisible(T)
  await expect(page.getByTestId('acal700-incomplet')).toHaveCount(0)
  await capture(page, 'ACAL700-perime')

  // Résultat complet RÉEL (fiche du catalogue) : la carte ne s'affiche pas.
  const complet = await calepinageSimule('700c')
  const lu = await lireJson(await page.request.get(`${CAL}/calepinages/${complet.id}/resultat/`, T), 'resultat')
  noter('700c total servi', lu.production.total)
  expect(lu.production.total.complete).toBe(true)
  await ouvrir(page, complet.id, 'onglet=production')
  await expect(page.getByTestId('cal-onglet-panneau').getByText('Mois par mois')).toBeVisible(T)
  await expect(page.getByTestId('acal700-incomplet')).toHaveCount(0)
  await capture(page, 'ACAL700-complet')

  // Tenu en dernier : « Renseigner » ouvre LE CHAMP servi (`cible.champ`), pas seulement la fiche.
  noter('700 hauteurs des boutons Renseigner', hauteurs)
  expect(Math.min(...hauteurs)).toBeGreaterThanOrEqual(44)
  expect(foyer, '« Renseigner » donne le focus au coefficient de température Pmax').toContain('id=pf-ft-tcpmax')
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL935 — sans matériel : « À compléter : N points » partout, jamais « indéterminé » ni « conforme ».
// ════════════════════════════════════════════════════════════════════════════
etape('P76.a-completer', ['ACAL935'], async ({ page, context, suivi }) => {
  await page.setViewportSize(BUREAU)
  await carteRefusee(context, suivi)
  const cal = await calepinageAvec('935', docSud(8))
  await designerMateriel(cal.id)
  await ouvrir(page, cal.id, 'onglet=toit')
  await page.getByRole('button', { name: 'Générer le devis' }).first().click()
  // Le titre du cadre : `cal-devis-etat` (aucune manquante listée) ou `cal-devis-indetermine` (liste servie).
  const carteDevis = page.getByTestId('cal-devis-cree')
  // Conception du lead pas encore calculée (pile chargée) : le produit demande de confirmer la pose.
  const confirmer = page.getByRole('button', { name: 'Confirmer et générer' })
  await expect(carteDevis.or(confirmer).first()).toBeVisible({ timeout: 300_000 })
  if (await confirmer.isVisible()) await confirmer.click()
  await expect(carteDevis).toBeVisible({ timeout: 300_000 })
  const cadre = carteDevis.getByTestId('cal-devis-etat')
  await expect(cadre).toBeVisible(T)
  await carteDevis.scrollIntoViewIfNeeded()
  const devis = await texte(cadre)
  noter('935 cadre devis', devis)
  noter('935 carte entière', await texte(carteDevis))
  await capture(page, 'ACAL935-devis')
  const compte = devis.match(/À compléter : (\d+) points?/)
  expect(compte, 'le cadre devis dit « À compléter : N points »').not.toBeNull()
  expect(await texte(carteDevis)).not.toMatch(/indéterminé|\bconforme\b/i)

  await ouvrir(page, cal.id, 'mode=expert&onglet=affectation')
  // Le résumé du verdict ne s'affiche qu'avec une proposition manuelle en cours (jamais enregistrée ici).
  const resume = page.getByTestId('cal234-verdict-etat')
  const proposer = async () => {
    const panneau = page.getByTestId('cal-onglet-panneau')
    const module = panneau.getByRole('button', { name: '1', exact: true }).first()
    await expect(module).toBeVisible(T)
    await module.click()
    // Les 8 modules en UNE chaîne : une chaîne d'un seul module serait bloquante, ce n'est pas l'objet.
    for (let i = 2; i <= 8; i += 1) {
      await panneau.getByRole('button', { name: String(i), exact: true }).first().click({ modifiers: ['Shift'] })
    }
    await expect(page.getByTestId('cal234-selection')).toContainText('8 module(s)')
    await page.getByTestId('cal234-champ-chaine').fill('1')
    await page.getByTestId('cal234-champ-mppt').fill('1')
    await page.getByTestId('cal234-champ-onduleur').fill('1')
    await page.getByTestId('cal234-affecter').click()
  }
  await proposer()
  await expect(resume).toContainText('À compléter', T)
  await resume.scrollIntoViewIfNeeded()
  const affectation = await texte(resume)
  noter('935 résumé affectation', affectation)
  await capture(page, 'ACAL935-affectation')
  expect(affectation).toContain('À compléter')
  expect(await texte(page.getByTestId('cal-onglet-panneau'))).not.toMatch(/indéterminé|\bconforme\b/i)

  await page.setViewportSize(TELEPHONE)
  await ouvrir(page, cal.id, 'mode=expert&onglet=affectation')
  await deplier(page)
  await proposer()
  await expect(resume).toContainText('À compléter', T)
  noter('935 résumé téléphone', await texte(resume))
  await resume.scrollIntoViewIfNeeded()
  await capture(page, 'ACAL935-telephone')

  // Tenu en dernier : « la même phrase » au cadre du devis et au résumé (« fini quand »).
  expect(affectation, `résumé vs cadre « ${devis} »`).toContain(compte[0])
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL792 — fenêtres de charge et de décharge de la batterie.
// ════════════════════════════════════════════════════════════════════════════
etape('P76.fenetres-batterie', ['ACAL792'], async ({ page, context, suivi }) => {
  await page.setViewportSize(BUREAU)
  await carteRefusee(context, suivi)
  const cal = await calepinageSimule('792', { hybride: true })
  await ouvrir(page, cal.id, 'mode=expert&onglet=batterie')
  const forme = page.getByTestId('acal167-declaration')
  await expect(forme).toBeVisible(T)
  const batteries = forme.locator('#acal167-produit option')
  noter('792 batteries proposées', (await batteries.allInnerTexts()).slice(0, 6))
  const choix = await batteries.evaluateAll((os) => os.find((o) => o.value && /Dyness 5 kWh/.test(o.textContent))?.value)
  if (choix) await forme.locator('#acal167-produit').selectOption(choix)
  await forme.locator('#acal167-strategie').selectOption('decalage')
  const bloc = page.getByTestId('acal792-fenetres')
  await expect(bloc).toBeVisible()
  const saisir = async (sorte, rang, debut, fin, soc) => {
    await page.getByTestId(`acal792-ajouter-${sorte}`).click()
    await page.locator(`#acal792-${sorte}-${rang}-debut`).fill(String(debut))
    await page.locator(`#acal792-${sorte}-${rang}-fin`).fill(String(fin))
    if (soc !== undefined) await page.locator(`#acal792-${sorte}-${rang}-soc`).fill(String(soc))
  }
  await saisir('charge', 0, 10, 14, 80)
  await saisir('decharge', 0, 18, 22)
  const [requete] = await Promise.all([
    page.waitForRequest((r) => ['POST', 'PUT', 'PATCH'].includes(r.method()) && /electrique|batterie/.test(r.url())),
    page.getByTestId('acal167-enregistrer').click(),
  ])
  noter('792 corps envoyé', requete.postData())
  await expect(page.getByTestId('acal167-message')).toBeVisible(T)
  noter('792 message', await texte(page.getByTestId('acal167-message')))
  const range = await py(`from apps.calepinage.models import Calepinage
from apps.calepinage.services.electrique import entree_stockee
sortie(entree_stockee(Calepinage.objects.get(pk=${Number(cal.id)})).get('batterie'))`)
  noter('792 persisté', range)
  expect(range.fenetres.charge[0].heures).toEqual([10, 11, 12, 13])
  expect(range.fenetres.charge[0].soc_cible_pct).toBe(80)
  expect(range.fenetres.decharge[0].heures).toEqual([18, 19, 20, 21])

  await page.reload()
  await expect(page.locator('#acal792-charge-0-soc')).toHaveValue('80', T)
  await expect(page.locator('#acal792-charge-0-debut')).toHaveValue('10')
  await expect(page.locator('#acal792-charge-0-fin')).toHaveValue('14')
  await expect(page.locator('#acal792-decharge-0-debut')).toHaveValue('18')
  await expect(page.locator('#acal792-decharge-0-fin')).toHaveValue('22')
  await page.getByTestId('acal792-fenetres').scrollIntoViewIfNeeded()
  await capture(page, 'ACAL792-bureau')

  // Fenêtre qui recouvre : l'erreur se pose sous la fenêtre fautive (refus ATTENDU, 409 « règle de paire »).
  suivi.attendre(/\/entree-electrique\//, 409)
  await saisir('charge', 1, 12, 15)
  await page.getByTestId('acal167-enregistrer').click()
  const erreur = page.getByTestId('acal792-charge-1-erreur')
  await expect(erreur).toBeVisible(T)
  noter('792 erreur sous la fenêtre 2', await texte(erreur))
  await expect(erreur).toContainText('Cette fenêtre recouvre une fenêtre de charge précédente')
  await expect(page.getByTestId('acal792-charge-0-erreur')).toHaveCount(0)
  await erreur.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await capture(page, 'ACAL792-recouvrement')

  // Trois fenêtres au plus.
  await page.locator('#acal792-charge-1-debut').fill('15')
  await page.locator('#acal792-charge-1-fin').fill('16')
  await page.getByTestId('acal792-ajouter-charge').click()
  await expect(page.getByTestId('acal792-ajouter-charge')).toBeDisabled()

  // Mesures de lecture : texte ≥ 12 px, cibles ≥ 44 px dans le bloc.
  const mesurer = () => page.getByTestId('acal792-fenetres').evaluate((el) => ({
    petits: [...el.querySelectorAll('p,label,button,input,span,legend')]
      .filter((e) => e.getBoundingClientRect().height && parseFloat(getComputedStyle(e).fontSize) < 12)
      .map((e) => (e.textContent || e.tagName).trim().slice(0, 40)),
    cibles: [...el.querySelectorAll('button,input,select')]
      .map((e) => [e.id || e.dataset.testid, Math.round(e.getBoundingClientRect().height)])
      .filter(([, h]) => h && h < 44),
    deborde: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }))
  noter('792 mesures bureau', await mesurer())
  await page.setViewportSize(TELEPHONE)
  await ouvrir(page, cal.id, 'mode=expert&onglet=batterie')
  await deplier(page)
  await expect(page.locator('#acal792-charge-0-soc')).toHaveValue('80', T)
  await page.getByTestId('acal792-fenetres').scrollIntoViewIfNeeded()
  const tel = await mesurer()
  noter('792 mesures téléphone', tel)
  await capture(page, 'ACAL792-telephone')
  await page.setViewportSize(BUREAU)
  await ouvrir(page, cal.id, 'mode=expert&onglet=batterie')

  // Écrêtage de pointe : les champs existent et restent vides.
  await expect(forme).toBeVisible(T)
  await page.locator('#acal167-strategie').selectOption('peak_shaving')
  await expect(page.locator('#acal792-part')).toHaveValue('')
  await expect(page.locator('#acal792-plafond')).toHaveValue('')
  await expect(page.getByTestId('acal792-pointe')).toContainText('Vide = aucune borne.')
  await page.getByTestId('acal792-pointe').screenshot({ path: join(CAPTURES, 'P76-ACAL792-pointe.png') })
  noter('792 mesures petits/cibles', { petits: tel.petits, cibles: tel.cibles })
  expect(tel.petits).toEqual([])
  expect(tel.cibles).toEqual([])
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL813 — optimiser pour un mois.
// ════════════════════════════════════════════════════════════════════════════
etape('P76.optimiser-mois', ['ACAL813'], async ({ page, context, suivi }) => {
  await page.setViewportSize(BUREAU)
  await carteRefusee(context, suivi)
  const cal = await calepinageSimule('813')
  await ouvrir(page, cal.id, 'mode=expert&onglet=optimiser')
  const panneau = page.getByTestId('acal469-panneau')
  await expect(panneau).toBeVisible(T)
  const critere = page.locator('#acal813-critere')
  noter('813 options', await critere.locator('option').allInnerTexts())
  expect(await critere.locator('option').count()).toBe(13)
  await critere.selectOption({ index: 7 })
  await expect(page.getByTestId('acal469-lancer')).toBeEnabled(T)
  await page.getByTestId('acal469-lancer').click()
  await expect(page.getByTestId('acal469-grille')).toBeVisible({ timeout: 300_000 })
  const mois = page.getByTestId('acal813-mois')
  await expect(mois).toBeVisible(T)
  const phrase = await texte(mois)
  noter('813 phrase du mois', phrase)
  noter('813 panneau', await texte(panneau))
  await mois.scrollIntoViewIfNeeded()
  await capture(page, 'ACAL813-bureau')
  expect(phrase).toMatch(/pour juillet/)
  expect(phrase).toMatch(/pour l’année/)
  expect(phrase).toMatch(/[+−-] ?[\d\s  ,]+ ?kWh en juillet/)
  const appliquer = page.getByTestId('acal813-appliquer')
  noter('813 bouton « Appliquer pour ce mois »', { present: await appliquer.count() })
  if (await appliquer.count()) {
    await appliquer.click()
    await expect(page.getByTestId('acal469-message')).toBeVisible(T)
    noter('813 message après application', await texte(page.getByTestId('acal469-message')))
    await capture(page, 'ACAL813-applique')
  }
  // Téléphone : page rouverte et balayage relancé (l'écran change de gabarit).
  await page.setViewportSize(TELEPHONE)
  await ouvrir(page, cal.id, 'mode=expert&onglet=optimiser')
  await critere.selectOption({ index: 7 })
  await page.getByTestId('acal469-lancer').click()
  await expect(mois).toBeVisible({ timeout: 300_000 })
  await mois.scrollIntoViewIfNeeded()
  await expect(mois).toContainText('kWh en juillet')
  await capture(page, 'ACAL813-telephone')
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL815 — pompage direct et avec réservoir, côte à côte.
// ════════════════════════════════════════════════════════════════════════════
etape('P76.pompage-reservoir', ['ACAL815'], async ({ page, context, suivi }) => {
  await page.setViewportSize(BUREAU)
  await carteRefusee(context, suivi)
  const cal = await calepinageSimule('815')
  // Variante retenue (les volumes mois par mois l'exigent) et pompe À PRIX : les pompes semées valent 0, le
  // service ne les cote pas. La pompe d'essai copie la courbe de l'OSP 30/8 et est supprimée en fin de fichier.
  const pompe = await py(`from apps.calepinage.models import Calepinage
from apps.calepinage.services.variantes import creer_variante
from apps.stock.selectors import produits_par_type_equipement
c = Calepinage.objects.get(pk=${Number(cal.id)})
creer_variante(c, nom='cloud8-I retenue', roof_layout=c.roof_layout, retenir=True, user=U.objects.get(username='demo_admin'))
p = next(p for p in produits_par_type_equipement(c.company, 'pompe', avec_prix=False)
         if p.nom.startswith('Pompe immergée OSP 30/8 '))
p.pk = None
p.id = None
p._state.adding = True
p.nom = '%s cloud8-I ${uniq('x')}' % p.nom
p.prix_vente = 10000
for champ in ('sku', 'code', 'reference'):
    if getattr(p, champ, None):
        setattr(p, champ, 'c8i-%s' % c.pk)
p.save()
sortie(p.pk)`)
  aNettoyer.produits.push(pompe)
  await ouvrir(page, cal.id, 'mode=expert&onglet=pompage')
  const forme = page.getByTestId('cal-pompage-form')
  await expect(forme).toBeVisible(T)
  const remplir = async (cle, v) => page.locator(`#cal-pompage-${cle}`).fill(String(v))
  await remplir('hmt_saisie', 60)
  await remplir('debit_souhaite_m3h', 20)
  await remplir('besoin_m3_jour', 24)
  const calculer = async () => {
    const [reponse] = await Promise.all([
      page.waitForResponse((r) => /\/pompage\/$/.test(r.url()) && r.request().method() === 'POST', { timeout: 200_000 }),
      forme.locator('button[type="submit"]').click(),
    ])
    const corps = await lireJson(reponse, 'pompage')
    noter('815 comparaison servie', corps.comparaison_reservoir ?? corps.comparaison)
    noter('815 pompe / motif volumes / erreurs', [corps.pompe?.nom, corps.motif_volumes, corps.erreurs])
    return corps
  }
  const zone = page.getByTestId('cal-pompage-comparaison')
  await calculer()
  await expect(zone).toBeVisible(T)
  await zone.scrollIntoViewIfNeeded()
  noter('815 sans fenêtre ni réservoir', await texte(zone))
  await expect(zone.locator('[data-option="direct"]')).toContainText('Non calculé')
  const lien = zone.locator('a[href="#cal-pompage-heures_demande_h"]')
  await expect(lien).toHaveText('Heures par jour où l’on tire l’eau')
  await zone.screenshot({ path: join(CAPTURES, 'P76-ACAL815-sans-saisie.png') })

  await remplir('heures_demande_h', 4)
  await remplir('volume_reservoir_m3', 30)
  await calculer()
  await expect(zone.locator('[data-option="direct"]')).toContainText('Débit de conception', T)
  const direct = await texte(zone.locator('[data-option="direct"]'))
  const reservoir = await texte(zone.locator('[data-option="avec_reservoir"]'))
  noter('815 cartes', { direct, reservoir })
  for (const t of [direct, reservoir]) {
    expect(t).toMatch(/Débit de conception : [\d,]+ m³\/h · Mois critique : \S+ · Jours où l'eau manque : \d+/)
  }
  // 24 m³/j tirés en 4 h : 6,0 m³/h en direct (le chiffre du contrat) ; le réservoir demande moins.
  expect(direct).toContain('Débit de conception : 6,0 m³/h')
  const debit = (t) => Number(t.match(/Débit de conception : ([\d,]+)/)[1].replace(',', '.'))
  expect(debit(reservoir)).toBeLessThan(debit(direct))
  const champ = page.locator('#cal-pompage-heures_demande_h')
  const hauteur = (await champ.boundingBox()).height
  noter('815 champ heures, hauteur px', hauteur)
  expect(hauteur).toBeGreaterThanOrEqual(44)
  expect(direct).toMatch(/^Pompage direct/i)
  expect(reservoir).toMatch(/^Avec le réservoir/i)
  const geometrie = async () => {
    const a = await zone.locator('[data-option="direct"]').boundingBox()
    const b = await zone.locator('[data-option="avec_reservoir"]').boundingBox()
    const z = await zone.boundingBox()
    return {
      conteneur: Math.round(z.width),
      direct: [a.x, a.y, a.width, a.height].map(Math.round),
      reservoir: [b.x, b.y, b.width, b.height].map(Math.round),
      cote_a_cote: Math.abs(a.y - b.y) < 2 && b.x > a.x + a.width - 1,
      deborde: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    }
  }
  await zone.scrollIntoViewIfNeeded()
  const atelier = await geometrie()
  noter('815 géométrie atelier 1440', atelier)
  expect(atelier.cote_a_cote, 'deux cartes empilées (D-ACAL-282)').toBe(false)
  await capture(page, 'ACAL815-atelier')

  // Plein écran (route /pompage) : la saisie ne suit pas, le serveur garde le dernier rendu.
  await page.goto(`/calepinage/${cal.id}/pompage`)
  await expect(forme).toBeVisible(T)
  await remplir('hmt_saisie', 60)
  await remplir('debit_souhaite_m3h', 20)
  await remplir('besoin_m3_jour', 24)
  await remplir('heures_demande_h', 4)
  await remplir('volume_reservoir_m3', 30)
  await calculer()
  await zone.scrollIntoViewIfNeeded()
  noter('815 géométrie page pompage 1440', await geometrie())
  await capture(page, 'ACAL815-page')
  await page.setViewportSize(TELEPHONE)
  await page.goto(`/calepinage/${cal.id}/pompage`)
  await deplier(page)
  await expect(forme).toBeVisible(T)
  await remplir('hmt_saisie', 60)
  await remplir('debit_souhaite_m3h', 20)
  await remplir('besoin_m3_jour', 24)
  await remplir('heures_demande_h', 4)
  await remplir('volume_reservoir_m3', 30)
  await calculer()
  await zone.scrollIntoViewIfNeeded()
  const tel = await geometrie()
  noter('815 géométrie téléphone', tel)
  await capture(page, 'ACAL815-telephone')
  expect(tel.cote_a_cote).toBe(false)
  expect(tel.deborde).toBeLessThanOrEqual(0)
})
