// (Suite d'acal22.spec.js, coupé en deux fichiers sans changer une ligne : ici la tablette et les rejeux.)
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
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { test, expect } from '@playwright/test'
import { groupe } from './_oracles.js'
import { py, fermerDjangoApresTout } from './_django.js'
import { RACINE } from './_enregistrement.js'
import { API_DJANGO, assurerSessionPage, uniq } from '../helpers.js'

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
