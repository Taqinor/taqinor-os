// (Suite d'acal21.spec.js, coupé en deux fichiers sans changer une ligne : ici ACAL2158, ACAL2173 et ACAL2150.)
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
