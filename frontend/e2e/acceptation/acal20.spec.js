import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, expect } from '@playwright/test'
import { groupe } from './_oracles.js'
import { py, fermerDjangoApresTout } from './_django.js'
import { RACINE } from './_enregistrement.js'
import { API_DJANGO, lireJson, textePdf, telephoneMobileUnique, uniq } from '../helpers.js'
import { rendu, stable } from './_etats.js'

/*
 * Preuve en direct du calepinage, lane J (session cloud8) : ACAL1253, ACAL1713, ACAL1311, ACAL1314, ACAL1280.
 * ACAL1252 (commande de lecture seule) est prouvée hors navigateur (captures/P76-ACAL1252-dryrun-demo.txt).
 * PVGIS est bouchonné côté serveur : aucun chiffre de production n'est jugé, seulement des égalités et des écrans.
 * La fidélité visuelle aux maquettes n'est pas jugée ici.
 */
const etape = groupe('ACAL', ['ACAL1253', 'ACAL1713', 'ACAL1311', 'ACAL1314', 'ACAL1280'])
fermerDjangoApresTout()

const CAL = `${API_DJANGO}/calepinage`
const T = { timeout: 180_000 }
const J = JSON.stringify
const CAPTURES = join(RACINE, 'docs/audits/acceptation/ACAL/captures')
const PIN = { lat: 33.5731, lng: -7.5898 }
const PAN_A = [[-7.5899, 33.5732], [-7.5897, 33.5732], [-7.5897, 33.5730], [-7.5899, 33.5730]]
const COURBE24 = Array.from({ length: 24 }, (_, h) => (h >= 8 && h < 20 ? 0.75 : 0.25))
const ETAT = '/tmp/claude-0/s/596478613946/scratchpad/laneJ/etat-16.json'
// Une pose que la conception raccorde en entier (deux chaînes de 8) : sans reste ni ratio sous le seuil bas.
const POSE = 16
const plat = (t) => String(t ?? '').replace(/\s+/g, ' ').trim()

const capture = async (page, nom, options = {}) => {
  mkdirSync(CAPTURES, { recursive: true })
  await page.screenshot({ path: join(CAPTURES, `P76-${nom}.png`), ...options })
}
const ecrire = (nom, texte) => writeFileSync(join(CAPTURES, nom), texte)

const document20 = (count) => ({
  version: 2,
  pin: PIN,
  modules: [{ id: 'm1', pmaxWc: 710 }],
  zones: [{
    id: 'z1', label: 'PAN-SUD', vertices: PAN_A, pitchDeg: 15, facingAzimuthDeg: 180,
    geometry: {
      count, azimuthDeg: 180.0, tiltDeg: 15.0, family: 'south', flush: true, moduleId: 'm1',
      origin: [PIN.lng, PIN.lat],
      panels: Array.from({ length: count }, (_, i) => ({ cx: -6 + (i % 6) * 2.4, cy: -4 + Math.floor(i / 6) * 1.4, n: i + 1, rangee: 'A' })),
    },
  }],
  consumption: { methode: 'courbe', courbe24: COURBE24, source: { origine: 'saisie', saisi_le: '2026-11-21T08:00:00Z' } },
})

async function creerLead(tag) {
  const nom = uniq(`cloud8-J ${tag}`)
  const tel = telephoneMobileUnique()
  const r = await py(`from apps.crm.models import Lead
from decimal import Decimal as D
co = U.objects.get(username='demo_admin').company
l = Lead.objects.create(company=co, nom=${J(nom)}, ville='Casablanca', telephone=${J(tel)}, type_installation='residentiel', facture_hiver=D('3400'), gps_lat=D('${PIN.lat}'), gps_lng=D('${PIN.lng}'))
sortie({'id': l.pk})`)
  return { id: r.id, nom }
}

const poserDocument = (calId, count) => py(`import json
from apps.calepinage.models import Calepinage
from apps.ventes.domain.geometrie import layout_hash
c = Calepinage.objects.get(pk=${Number(calId)})
lay = json.loads(${J(J(document20(count)))})
ancien = c.roof_layout or {}
if ancien.get('modules'):
    lay['modules'] = ancien['modules']
    for z in lay['zones']:
        z['geometry']['moduleId'] = lay['modules'][0]['id']
c.roof_layout, c.layout_hash = lay, layout_hash(lay)
c.save(update_fields=['roof_layout', 'layout_hash'])
sortie(1)`)

/** La conception du lead, telle que le calepinage la lit : module, onduleur, compte de panneaux. */
const lireConception = (calId) => py(`from apps.calepinage.models import Calepinage
from apps.calepinage.services.equipements import materiel_retenu, comptes_differents, _panneaux_de_la_conception
from apps.stock.models import Produit
c = Calepinage.objects.get(pk=${Number(calId)})
m = materiel_retenu(c)
noms = {k: Produit.objects.get(pk=v).nom for k, v in (m.get('produits') or {}).items()}
sortie({'produits': m.get('produits') or {}, 'noms': noms, 'prevus': _panneaux_de_la_conception(c), 'ecart': comptes_differents(c), 'non_propose': m.get('onduleur_non_propose'), 'avert': m.get('avertissements')})`)

/** Désigne le MODULE de la conception (le document doit nommer une fiche), jamais l'onduleur. */
const designerModule = (calId, moduleId) => py(`from apps.calepinage.models import Calepinage
from apps.calepinage.services.electrique import enregistrer_entree
from apps.stock.selectors_fiche_technique import produits_modules_qs, specs_for_produit
from apps.ventes.domain.geometrie import layout_hash
c = Calepinage.objects.get(pk=${Number(calId)})
p = next(p for p in produits_modules_qs(c.company) if p.pk == ${Number(moduleId)})
enregistrer_entree(c, {'module_produit': p.pk}, user=U.objects.get(username='demo_admin'))
c.refresh_from_db()
lay = c.roof_layout
ident = 'produit-%d' % p.pk
f = specs_for_produit(p) or {}
lay['modules'][0].update(id=ident, produitId=p.pk, libelle=p.nom, source='fiche', **{d: None if f.get(k) in (None, '') else float(f[k]) for d, k in (('longueurMm', 'longueur_mm'), ('largeurMm', 'largeur_mm'), ('epaisseurMm', 'epaisseur_mm'), ('poidsKg', 'poids_kg'))})
for z in lay['zones']:
    z['geometry']['moduleId'] = ident
c.roof_layout, c.layout_hash = lay, layout_hash(lay)
c.save(update_fields=['roof_layout', 'layout_hash'])
sortie(p.nom)`)

const simuler = (calId) => py(`from apps.calepinage.models import Calepinage
from apps.calepinage.services.simulation import simuler_calepinage, SimulationRefusee
try:
    simuler_calepinage(Calepinage.objects.get(pk=${Number(calId)}), forcer=True)
    sortie(None)
except SimulationRefusee as e:
    sortie('%s : %s' % (getattr(e, 'champ', ''), e))`)

const lireResultat = (calId) => py(`from apps.calepinage.models import Calepinage
r = Calepinage.objects.get(pk=${Number(calId)}).resultat or {}
sortie({'entree': r.get('entree_electrique'), 'repris': r.get('onduleur_repris'), 'non_repris': r.get('onduleur_non_repris'), 'p50': ((r.get('production') or {}).get('total') or {}).get('p50_kwh'), 'cles': sorted(r)})`)

async function carteRefusee(context, suivi) {
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    const reelle = await route.fetch()
    const corps = await reelle.json()
    corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-c8j', mapboxToken: null }
    await route.fulfill({ response: reelle, json: corps })
  })
  suivi.attendre(/api\.maptiler\.com/, 403)
  await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({
    status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}',
  }))
}

const ouvrirAtelier = async (page, id, q = '') => {
  await page.goto(`/calepinage/${id}${q}`)
  await expect(page.getByTestId('cal-barre-projet')).toBeVisible({ timeout: 240_000 })
  await expect(page.locator('#rp9-status')).not.toHaveText(/^Chargement/, { timeout: 240_000 })
}
const versEtape = async (page, cle) => {
  const bouton = page.getByTestId(`cal-etape-${cle}`)
  await expect(async () => {
    await bouton.click()
    await expect(bouton).toHaveAttribute('aria-current', 'step', { timeout: 3_000 })
  }).toPass({ timeout: 90_000 })
}

/** La relance de la conception est finie : rien ne changera plus sans geste. */
const attendreRecalcul = (page, calId) => expect.poll(async () => (await lireJson(await page.request.get(`${CAL}/calepinages/${calId}/resultat/`, T), 'résultat')).conception?.en_recalcul,
  { timeout: 400_000, intervals: [5000], message: 'conception recalculée' }).toBe(false)

/** Le calepinage de départ, partagé entre les parcours (refait s'il manque). */
async function preparer(page) {
  try {
    const garde = JSON.parse(readFileSync(ETAT, 'utf8'))
    const r = await page.request.get(`${CAL}/calepinages/${garde.id}/`, T)
    if (r.ok()) {
      await attendreRecalcul(page, garde.id)
      return garde
    }
  } catch { /* aucun état gardé */ }
  const lead = await creerLead('original')
  const cal = await lireJson(await page.request.post(`${CAL}/calepinages/`, { ...T, data: { lead: lead.id, titre: uniq('cloud8-J original') } }), 'calepinage')
  await poserDocument(cal.id, 8)
  await expect.poll(async () => {
    await page.request.get(`${CAL}/calepinages/${cal.id}/apercu-devis/`, T)
    return Boolean((await lireConception(cal.id)).prevus)
  }, { timeout: 400_000, intervals: [5000], message: 'conception du lead calculée' }).toBe(true)
  await poserDocument(cal.id, (await lireConception(cal.id)).prevus)
  let c
  await expect.poll(async () => {
    await page.request.get(`${CAL}/calepinages/${cal.id}/apercu-devis/`, T)
    c = await lireConception(cal.id)
    if (c.ecart && !c.ecart.includes(undefined)) await poserDocument(cal.id, c.ecart[1])
    return Boolean(c.produits.onduleur && c.produits.module && !c.ecart)
  }, { timeout: 400_000, intervals: [8000], message: 'conception avec onduleur, même compte que la pose' }).toBe(true)
  await designerModule(cal.id, c.produits.module)
  await poserDocument(cal.id, POSE)
  await expect.poll(async () => {
    await page.request.get(`${CAL}/calepinages/${cal.id}/apercu-devis/`, T)
    const x = await lireConception(cal.id)
    return Boolean(x.produits.onduleur && x.prevus === POSE && !x.ecart)
  }, { timeout: 400_000, intervals: [8000], message: `conception avec onduleur pour la pose de ${POSE} panneaux` }).toBe(true)
  await attendreRecalcul(page, cal.id)
  const etat = { id: cal.id, lead: lead.id, nom: lead.nom }
  writeFileSync(ETAT, J(etat))
  return etat
}

// ═══════════════════════════ ACAL1253 ═══════════════════════════
etape('P76.copie-onduleur', ['ACAL1253'], async ({ page, context, suivi }) => {
  test.setTimeout(1_500_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await carteRefusee(context, suivi)
  suivi.attendre(/\/calepinages\/\d+\/simuler\//, 409)
  const cal = await preparer(page)
  const conception = await lireConception(cal.id)
  console.log(`[1253] original ${cal.id} · conception ${J(conception)}`)
  const refus = await simuler(cal.id)
  expect(refus, 'simulation de l’original').toBeNull()
  const original = await lireResultat(cal.id)
  console.log(`[1253] original entrée ${J(original.entree)} · repris ${J(original.repris)} · p50 ${original.p50}`)
  expect(original.entree?.onduleur_produit ?? null, 'l’original ne désigne AUCUN onduleur (il le lit de la conception)').toBeNull()
  expect(original.p50, 'P50 de l’original').toBeTruthy()
  const electrique = (await lireJson(await page.request.get(`${CAL}/calepinages/${cal.id}/resultat/`, T), 'résultat')).electrique
  const seuilBas = await py(`from apps.calepinage.models import Calepinage
from apps.calepinage.services.electrique import _reglages_electrique_societe
from core.electrique.onduleurs import bornes_dc_ac
sortie(bornes_dc_ac(_reglages_electrique_societe(Calepinage.objects.get(pk=${Number(cal.id)}))).seuil_bas.valeur)`)
  console.log(`[1253] original chaînage ${J(electrique?.chainage)} · onduleurs ${J(electrique?.onduleurs)} · seuil bas ${seuilBas}`)
  expect(electrique?.chainage?.reste, 'toute la pose de l’original est raccordée').toBe(0)
  expect(electrique.onduleurs[0].ratio_dc_ac, 'ratio DC/AC au moins au seuil bas').toBeGreaterThanOrEqual(Number(seuilBas ?? 0))

  const autre = await creerLead('cible')
  await ouvrirAtelier(page, cal.id, '?mode=expert')
  const bouton = page.getByTestId('cal-fiche-dupliquer')
  if (!(await bouton.isVisible())) await page.getByRole('button', { name: 'Avancé' }).first().click()
  await bouton.click()
  await expect(page.getByTestId('cal-fiche-dupliquer-confirmation')).toBeVisible()
  const champ = page.getByTestId('cal-fiche-dupliquer-lead').locator('input, [role="combobox"], button').first()
  await champ.click()
  await page.keyboard.type(autre.nom)
  await page.getByRole('option', { name: new RegExp(autre.nom) }).first().click()
  await capture(page, 'ACAL1253-confirmation')
  const reponse = page.waitForResponse((r) => r.request().method() === 'POST' && /\/dupliquer\/$/.test(r.url()), { timeout: 60_000 })
  await page.getByTestId('cal-fiche-dupliquer-confirmer').click()
  const r = await reponse
  const corps = await r.json()
  expect(r.status(), J(corps).slice(0, 400)).toBeLessThan(300)
  const copieId = corps.calepinage
  await page.waitForURL(new RegExp(`/calepinage/${copieId}(\\D|$)`), T)
  await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {})

  const copie = await lireResultat(copieId)
  console.log(`[1253] copie ${copieId} entrée ${J(copie.entree)} · repris ${J(copie.repris)}`)
  console.log(`[1253] copie ${copieId} onduleur_non_repris ${J(copie.non_repris)}`)
  expect(copie.entree?.onduleur_produit, 'onduleur désigné explicitement sur la copie').toBe(conception.produits.onduleur)
  expect(copie.repris, 'provenance « repris de l’original »').toEqual({ calepinage: cal.id, onduleur_produit: conception.produits.onduleur })

  const refusCopie = await simuler(copieId)
  expect(refusCopie, 'simulation de la copie').toBeNull()
  const apres = await lireResultat(copieId)
  console.log(`[1253] P50 original ${original.p50} · P50 copie ${apres.p50}`)

  await ouvrirAtelier(page, copieId, '?mode=expert') // relire la copie
  await page.getByRole('button', { name: 'Guidé', exact: true }).click()
  await versEtape(page, 'electrique')
  const liste = page.locator('#cel-onduleur-choix')
  await expect(liste).toBeVisible(T)
  await expect(liste).toHaveValue(String(conception.produits.onduleur), T)
  const choisi = plat(await liste.locator('option:checked').textContent())
  console.log(`[1253] liste « Onduleur » de la copie relue : ${choisi}`)
  await liste.scrollIntoViewIfNeeded()
  await capture(page, 'ACAL1253-copie-onduleur')
  expect((await lireResultat(copieId)).entree?.onduleur_produit, 'même onduleur après relecture').toBe(conception.produits.onduleur)
  expect(apres.p50, 'même P50 à conception égale').toBe(original.p50)
})

// ═══════════════════════════ ACAL1713 ═══════════════════════════
etape('P76.schema-sans-norme', ['ACAL1713'], async ({ page, context, suivi }) => {
  test.setTimeout(900_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await carteRefusee(context, suivi)
  suivi.attendre(/\/calepinages\/\d+\/simuler\//, 409)
  const cal = await preparer(page)
  const norme = await py(`from apps.calepinage.models import ParametresCalepinage
p = ParametresCalepinage.objects.filter(company=U.objects.get(username='demo_admin').company).first()
sortie(p.norme_electrique if p else None)`)
  console.log(`[1713] norme société : ${J(norme)}`)
  expect(norme?.norme ?? null, 'aucune norme électrique choisie').toBeNull()

  // Le lien « …/schema » mène à l'écran guidé : sa vue « Schéma détaillé » est la planche servie.
  await page.goto(`/calepinage/${cal.id}/schema`)
  await expect(page.getByTestId('csch-detaille')).toBeVisible({ timeout: 240_000 })
  await capture(page, 'ACAL1713-guide-blocs-1440x900')
  await page.getByTestId('csch-detaille').click()
  await expect(page.getByTestId('csch-detaille')).toHaveAttribute('aria-pressed', 'true')
  await capture(page, 'ACAL1713-guide-detaille-1440x900')
  // L'onglet expert « Schéma unifilaire ».
  await page.goto(`/calepinage/${cal.id}?mode=expert&onglet=schema`)
  const vignette = page.getByTestId('cal195-svg')
  await expect(vignette).toBeVisible({ timeout: 240_000 })
  await vignette.scrollIntoViewIfNeeded()
  const tenue = await vignette.evaluate((el) => {
    const svg = el.querySelector('svg')
    const a = el.getBoundingClientRect(), b = svg.getBoundingClientRect()
    return { boite: [Math.round(a.width), Math.round(a.height)], svg: [Math.round(b.width), Math.round(b.height)], defile: [el.scrollWidth, el.scrollHeight, el.clientWidth, el.clientHeight] }
  })
  console.log(`[1713] vignette ${J(tenue)}`)
  await capture(page, 'ACAL1713-onglet-1440x900')
  await vignette.click()
  const dialogue = page.getByRole('dialog', { name: 'Schéma unifilaire agrandi' })
  await expect(dialogue).toBeVisible()
  await expect(dialogue.getByTestId('csch-vue')).toBeVisible()
  await capture(page, 'ACAL1713-agrandi-1440x900')
  await page.keyboard.press('Escape')

  // Le SVG SERVI (la planche), mesuré tel quel, hors de l'habillage de l'écran.
  const feuille = await vignette.evaluate((el) => {
    const copie = el.querySelector('svg').cloneNode(true)
    const hote = document.createElement('div')
    hote.style.cssText = 'position:fixed;left:0;top:0;width:1122px;z-index:99999;background:#fff'
    copie.removeAttribute('class')
    copie.style.cssText = 'display:block;width:1122px;height:auto'
    hote.appendChild(copie)
    document.body.appendChild(hote)
    hote.id = 'c8j-feuille'
    const vb = copie.viewBox.baseVal
    const textes = [...copie.querySelectorAll('text')].map((t) => {
      const bb = t.getBBox(), m = t.getCTM(), s = copie.getScreenCTM(), r = t.getBoundingClientRect()
      return { texte: t.textContent, g: r.left, d: r.right, h: r.top, b: r.bottom, w: bb.width, m: Boolean(m && s) }
    })
    const R = copie.getBoundingClientRect()
    return { viewBox: [vb.width, vb.height], largeur: R.width, hauteur: R.height, dehors: textes.filter((t) => t.g < R.left - 1 || t.d > R.right + 1 || t.h < R.top - 1 || t.b > R.bottom + 1).map((t) => t.texte), textes: textes.map((t) => t.texte) }
  })
  await page.locator('#c8j-feuille').screenshot({ path: join(CAPTURES, 'P76-ACAL1713-planche-servie.png') })
  await page.evaluate(() => document.getElementById('c8j-feuille').remove())
  ecrire('P76-ACAL1713-textes-svg.txt', feuille.textes.join('\n'))
  console.log(`[1713] viewBox ${J(feuille.viewBox)} · textes hors feuille ${J(feuille.dehors)}`)
  const iBandeau = feuille.textes.findIndex((t) => t.startsWith('Calibres et sections non calculés'))
  expect(iBandeau, 'bandeau de norme absente').toBeGreaterThanOrEqual(0)
  const lignes = feuille.textes.slice(iBandeau)
  console.log(`[1713] bandeau (${lignes.length} lignes) : ${J(lignes)}`)
  expect(lignes.length, 'bandeau replié sur trois lignes au plus').toBeLessThanOrEqual(3)
  const bandeau = plat(lignes.join(' '))
  for (const bout of ['disjoncteur', 'compteur de production', 'TGBT', 'compteur du réseau', 'dépend de la norme']) {
    expect(bandeau, `le bandeau dit « ${bout} » dans ses trois lignes`).toContain(bout)
  }
  expect(feuille.dehors, 'aucun texte hors de la feuille').toEqual([])
  const tout = plat(feuille.textes.join(' '))
  expect(tout, 'cartouche : nom du lead').toContain(cal.nom)
  for (const [quoi, motif] of [['panneaux', /(panneau|module)/i], ['onduleur', /onduleur/i], ['coffrets', /coffret/i], ['protections', /(parafoudre|sectionneur|fusible|barrette)/i], ['quantités', /\d+ u\b/]]) {
    expect(tout, `nomenclature : ${quoi}`).toMatch(motif)
  }

  const telechargerPar = async (testid) => {
    const bouton = page.getByTestId(testid)
    await bouton.scrollIntoViewIfNeeded()
    const attente = page.waitForEvent('download', { timeout: 120_000 })
    await bouton.click()
    return readFileSync(await (await attente).path())
  }
  // La planche elle-même, téléchargée par l'écran (SVG).
  const planche = (await telechargerPar('calx236-telecharger-svg')).toString('utf8')
  writeFileSync(join(CAPTURES, 'P76-ACAL1713-planche-telechargee.svg'), planche)
  const textesPlanche = await page.evaluate((svg) => [...new DOMParser().parseFromString(svg, 'image/svg+xml').querySelectorAll('text')].map((t) => t.textContent), planche)
  expect(textesPlanche, 'planche téléchargée : mêmes textes').toEqual(feuille.textes)
  // La planche en PDF : la page « schéma » du rapport d'étude.
  let reponse
  await expect.poll(async () => {
    reponse = await page.request.get(`${CAL}/calepinages/${cal.id}/rapport-etude.pdf`, { timeout: 180_000 })
    return reponse.status()
  }, { timeout: 150_000, intervals: [3000] }).not.toBe(202)
  if (reponse.status() !== 200) console.log(`[1713] refus ${await reponse.text()}`)
  console.log(`[1713] rapport-etude.pdf ${reponse.status()}`)
  expect(reponse.status(), 'rapport d’étude').toBe(200)
  const rapport = await reponse.body()
  expect(rapport.subarray(0, 4).toString()).toBe('%PDF')
  writeFileSync(join(CAPTURES, 'P76-ACAL1713-rapport.pdf'), rapport)
  const texte = await textePdf(rapport)
  ecrire('P76-ACAL1713-rapport-pdf.txt', texte)
  for (const bout of ['Côté alternatif non dessiné', 'dépend de la norme', 'Nomenclature des équipements', 'Barrette de terre', cal.nom]) {
    expect(plat(texte), `PDF de la planche : « ${bout} »`).toContain(bout)
  }
  // Le bouton PDF de l'onglet livre un AUTRE dessin (schéma en blocs, ACAL1507) : relevé, pas exigé ici.
  const blocs = await textePdf(await telechargerPar('calx235-telecharger-pdf'))
  ecrire('P76-ACAL1713-bouton-pdf.txt', blocs)
  console.log(`[1713] bouton PDF : bandeau ${blocs.includes('Côté alternatif non dessiné')} · nomenclature ${blocs.includes('Nomenclature')} · client ${plat(blocs).includes(cal.nom)}`)
  expect(tenue.defile[0], 'la vignette ne rogne pas la planche en largeur').toBeLessThanOrEqual(tenue.defile[2] + 1)
  expect(tenue.defile[1], 'la vignette ne rogne pas la planche en hauteur').toBeLessThanOrEqual(tenue.defile[3] + 1)

  // Relire : même planche (rendu pur).
  await page.reload()
  await expect(page.getByTestId('cal195-svg')).toBeVisible({ timeout: 240_000 })
  const relu = await page.getByTestId('cal195-svg').evaluate((el) => [...el.querySelectorAll('text')].map((t) => t.textContent))
  expect(relu, 'rouvrir ⇒ mêmes textes').toEqual(feuille.textes)
})

// ═══════════════════════════ ACAL1314 ═══════════════════════════
const lireTuiles = (page) => page.locator('[data-testid^="client-tuile-"]').evaluateAll((els) => els.map((e) => [e.getAttribute('data-testid'), e.innerText.replace(/\s+/g, ' ').trim()]))

etape('P76.montrer-client', ['ACAL1314'], async ({ page, context, suivi, testInfo }) => {
  test.setTimeout(1_500_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await carteRefusee(context, suivi)
  suivi.attendre(/\/calepinages\/\d+\/simuler\//, 409)
  const cal = await preparer(page)
  expect(await simuler(cal.id), 'simulation').toBeNull()
  const p50 = (await lireResultat(cal.id)).p50
  const poses = await py(`from apps.calepinage.models import Calepinage
sortie(sum(len((z.get('geometry') or {}).get('panels') or []) for z in Calepinage.objects.get(pk=${Number(cal.id)}).roof_layout['zones']))`)
  const devisAvant = await py(`from apps.calepinage.models import Calepinage
sortie(Calepinage.objects.get(pk=${Number(cal.id)}).devis_id)`)

  const telephone = async () => {
    const ctx = await context.browser().newContext({
      baseURL: testInfo.project.use.baseURL, storageState: await context.storageState(),
      viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
      locale: 'fr-FR', timezoneId: 'Africa/Casablanca', serviceWorkers: 'block',
    })
    await carteRefusee(ctx, suivi)
    const p = await ctx.newPage()
    suivi.surveiller(p)
    p.setDefaultTimeout(60_000)
    return { ctx, p }
  }
  const tel = await telephone()
  const p = tel.p
  const ouvrirClient = async () => {
    await expect(p.getByTestId('cal-vue-client')).toBeVisible({ timeout: 240_000 })
    await expect(p.getByTestId('client-soleil')).toBeVisible({ timeout: 240_000 })
    await expect(p.getByTestId('client-tuiles')).toBeVisible(T)
  }

  if (!devisAvant) {
    await p.goto(`/calepinage/${cal.id}/client`)
    await ouvrirClient()
    const envoi = p.getByTestId('client-envoyer-lien')
    await expect(envoi).toBeDisabled()
    await expect(p.getByTestId('client-lien-raison')).toContainText('Aucun devis n’est lié à ce calepinage')
    await capture(p, 'ACAL1314-telephone-sans-devis')
    // Générer le devis au bureau (le geste réel).
    suivi.attendre(new RegExp(`/calepinages/${cal.id}/generer-devis/`), 409)
    await ouvrirAtelier(page, cal.id)
    await versEtape(page, 'documents')
    const generer = page.getByTestId('cal-generer-devis')
    await expect(generer).toBeEnabled({ timeout: 240_000 })
    const finale = page.waitForResponse(async (r) => {
      if (r.request().method() !== 'POST' || !r.url().includes(`/calepinages/${cal.id}/generer-devis/`)) return false
      return !(r.status() === 409 && ['simulation_en_cours', 'idempotency_en_cours'].includes((await r.json().catch(() => ({}))).code))
    }, { timeout: 400_000 })
    await generer.click()
    const r = await finale
    expect(r.status(), J(await r.json().catch(() => ({}))).slice(0, 600)).toBeLessThan(300)
    await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {})
    expect(await simuler(cal.id), 'simulation après le devis').toBeNull()
  }
  await page.goto('about:blank')

  // Depuis le relevé : « Montrer au client » puis « Retour au relevé ».
  await p.goto(`/calepinage/${cal.id}/releve`)
  // L'entrée du relevé vers la vue client porte aujourd'hui le libellé « Voir en 3D ».
  await expect(p.getByTestId('releve-voir-3d')).toBeVisible({ timeout: 240_000 })
  await capture(p, 'ACAL1314-telephone-releve')
  await p.getByTestId('releve-voir-3d').click()
  await p.waitForURL(new RegExp(`/calepinage/${cal.id}/client`))
  await ouvrirClient()
  // La tuile « panneaux » vient du document seul ; les autres attendent résultat, contexte et moteur.
  await expect(p.getByTestId('client-tuile-couverture'), 'tuiles chiffrées chargées').toBeVisible({ timeout: 180_000 })
  const tuiles = await lireTuiles(p)
  const corps = plat(await p.getByTestId('cal-vue-client').innerText())
  console.log(`[1314] tuiles ${J(tuiles)} · posés ${poses} · p50 ${p50} · texte « ${corps.slice(0, 600)} »`)
  await capture(p, 'ACAL1314-telephone-390x844')
  const parCle = Object.fromEntries(tuiles)
  expect(parCle['client-tuile-panneaux'], 'tuile panneaux = document enregistré').toMatch(new RegExp(`(^|\\D)${poses} `))
  expect(parCle['client-tuile-kwh'], 'tuile kWh présente').toMatch(/kWh/)
  expect((parCle['client-tuile-kwh'] ?? '').replace(/\D/g, ''), 'tuile kWh = P50 enregistré').toContain(String(Math.round(p50)))
  expect(parCle['client-tuile-couverture'], 'tuile de couverture présente').toMatch(/%/)
  await expect(p.getByTestId('client-mention-simulation')).toContainText('Les montants figurent dans le devis.')

  // La 3D tourne au doigt.
  const debut3d = Date.now()
  await expect(p.getByText('Glissez un doigt pour tourner autour'), 'la vue 3D est prête').toBeVisible({ timeout: 180_000 })
  console.log(`[1314] 3D prête après ${Date.now() - debut3d} ms de plus`)
  const avant = await p.screenshot({ clip: { x: 0, y: 120, width: 390, height: 380 } })
  const cdp = await tel.ctx.newCDPSession(p)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 80, y: 320 }] })
  for (let x = 100; x <= 320; x += 20) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: 320 }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await stable(() => p.screenshot({ clip: { x: 0, y: 120, width: 390, height: 380 } }))
  const apres = await p.screenshot({ clip: { x: 0, y: 120, width: 390, height: 380 } })
  await capture(p, 'ACAL1314-telephone-apres-glissement')
  const tourne = Buffer.compare(avant, apres) !== 0
  console.log(`[1314] image changée après glissement : ${tourne}`)

  // Le soleil : saison et heure.
  const soleil = p.getByTestId('client-soleil')
  const quand = soleil.locator('.cal-client-soleil-quand')
  const ete = plat(await quand.innerText())
  await soleil.getByRole('button', { name: 'Hiver' }).click()
  await expect(soleil.getByRole('button', { name: 'Hiver' })).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => plat(await quand.innerText())).not.toBe(ete)
  const hiver = plat(await quand.innerText())
  const curseur = soleil.getByRole('slider', { name: 'Heure du soleil' })
  await curseur.focus()
  await p.keyboard.press('ArrowRight')
  await expect.poll(async () => plat(await quand.innerText())).not.toBe(hiver)
  console.log(`[1314] soleil : ouverture « ${ete} » · Hiver « ${hiver} » · après curseur « ${plat(await quand.innerText())} »`)
  await capture(p, 'ACAL1314-telephone-hiver')

  // Envoyer le lien : le lien du devis, le même aux deux fois.
  const liens = () => py(`from django.apps import apps as R
from apps.calepinage.models import Calepinage
M = R.get_model('ventes', 'ShareLink')
champs = [f.name for f in M._meta.fields]
d = Calepinage.objects.get(pk=${Number(cal.id)}).devis_id
sortie({'devis': d, 'n': M.objects.filter(devis_id=d).count() if 'devis' in champs else champs})`)
  const recus = []
  await tel.ctx.route(/https:\/\/(wa\.me|api\.whatsapp\.com)\//, (route) => {
    recus.push(route.request().url())
    return route.fulfill({ status: 200, contentType: 'text/html', body: '<p>whatsapp (bouchon)</p>' })
  })
  const envoyer = async () => {
    const bouton = p.getByTestId('client-envoyer-lien')
    await expect(bouton).toBeEnabled(T)
    const n = recus.length
    const popup = p.waitForEvent('popup')
    await bouton.click()
    const onglet = await popup
    await expect.poll(() => recus.length, T).toBeGreaterThan(n)
    await onglet.close()
    return decodeURIComponent(recus.at(-1))
  }
  const un = await envoyer()
  const nUn = await liens()
  const deux = await envoyer()
  const nDeux = await liens()
  const chemin = (u) => (u.match(/\/proposal[^\s&]*/) ?? u.match(/https?:\/\/[^\s&]*\/(p|proposition|devis)\/[^\s&]*/) ?? [null])[0]
  console.log(`[1314] lien 1 ${un.slice(0, 400)}`)
  console.log(`[1314] liens en base ${J(nUn)} puis ${J(nDeux)} · chemins ${chemin(un)} / ${chemin(deux)}`)
  expect(chemin(un), 'lien de la page client').toBeTruthy()
  expect(chemin(deux), 'même lien à la seconde fois').toBe(chemin(un))
  expect(nDeux, 'aucun nouveau lien à la seconde fois').toEqual(nUn)

  await p.getByTestId('client-retour-releve').click()
  await p.waitForURL(new RegExp(`/calepinage/${cal.id}/releve`))
  // Le relevé rechargé redit les mesures du toit avant d'être photographié.
  await expect(p.getByRole('textbox', { name: 'Longueur' }).or(p.getByRole('spinbutton', { name: 'Longueur' })), 'relevé rechargé après le retour')
    .toHaveValue(/\d/, { timeout: 120_000 })
  await capture(p, 'ACAL1314-telephone-retour-releve')
  await tel.ctx.close()
  expect(tourne, 'la 3D tourne au doigt').toBe(true)
})

// ═══════════════════════════ ACAL1311 ═══════════════════════════
const VIDES = ['salissure_mensuelle_pct', 'indisponibilite_forfait_pct', 'ohmique_ac_conception_pct', 'ohmique_dc_conception_pct', 'mismatch_fabricant_pct', 'lid_par_techno']
const SAISIS = ['b0_iam', 'albedo_mensuel']
const SOCIETE = "from apps.calepinage.models import ParametresCalepinage\np = ParametresCalepinage.objects.get(company=U.objects.get(username='demo_admin').company)"

etape('P76.demarrage-rapide', ['ACAL1311'], async ({ page }) => {
  test.setTimeout(600_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  // Réglages PARTAGÉS : l'état exact est lu, puis remis en fin d'étape (finally).
  const avant = await py(`${SOCIETE}\nsortie(p.simulation)`)
  writeFileSync('/tmp/claude-0/s/596478613946/scratchpad/laneJ/reglages-avant.json', J(avant))
  try {
    await py(`import json
${SOCIETE}
s = dict(p.simulation)
for k in json.loads(${J(J(VIDES))}):
    s.pop(k, None)
for k in json.loads(${J(J(SAISIS))}):
    s[k] = {'valeur': s[k]['valeur'], 'source': 'societe', 'reference': 'cloud8-J saisi'}
p.simulation = s
p.save(update_fields=['simulation'])
sortie(1)`)
    await page.goto('/calepinage/reglages/demarrage-rapide')
    const bloc = page.getByTestId('acal405-demarrage')
    await expect(bloc).toBeVisible(T)
    const appliquer = page.getByTestId('acal405-appliquer')
    await expect(appliquer).toBeVisible(T)
    await capture(page, 'ACAL1311-avant-1440x900')
    await capture(page, 'ACAL1311-avant-page', { fullPage: true })
    const fil = page.getByRole('navigation', { name: 'Fil d’Ariane' })
    await expect(fil).toContainText(/Réglages\s*\/\s*Calepinage\s*\/\s*Démarrage rapide/)
    const entetes = (await bloc.locator('.cal-dr-entete > span').allTextContents()).map(plat).filter(Boolean)
    console.log(`[1311] colonnes ${J(entetes)}`)
    expect(entetes.join(' | ').toLowerCase()).toMatch(/remplir.*réglage.*valeur proposée.*source.*état/)
    const texte = await bloc.innerText()
    ecrire('P76-ACAL1311-texte-avant.txt', texte)
    console.log(`[1311] bouton « ${plat(await appliquer.innerText())} »`)
    const bruts = texte.replace(/https?:\/\/\S+/g, '').match(/\b[a-z0-9]+(_[a-z0-9]+)+\b|\{"/g)
    console.log(`[1311] clés brutes / JSON : ${J(bruts)}`)
    const cases = bloc.getByRole('checkbox')
    const etats = await cases.evaluateAll((els) => els.map((e) => ({ nom: e.getAttribute('aria-label'), cochee: e.checked ?? e.getAttribute('aria-checked') === 'true', grisee: e.disabled })))
    console.log(`[1311] cases ${J(etats)}`)
    expect(etats.filter((e) => e.cochee && !e.grisee).length, '6 cases cochées (vides)').toBe(6)
    expect(etats.filter((e) => !e.cochee && e.grisee && /non remplacé/.test(e.nom)).length >= 2, 'les saisis : décochés et grisés').toBe(true)
    for (const cle of SAISIS) await expect(page.getByTestId(`acal405-etat-${cle}`)).toContainText('Déjà renseigné par vous')
    await expect(appliquer).toHaveText('Remplir les 6 réglages vides')
    await expect(page.getByTestId('acal405-saisir-main')).toHaveText('Tout saisir à la main')
    await expect(page.getByTestId('acal405-saisir')).toBeVisible()
    const source = bloc.getByRole('link', { name: /^Ouvrir la source/ }).first()
    await expect(source).toHaveAttribute('href', /^https:\/\//)
    console.log(`[1311] première source « ${plat(await source.locator('xpath=ancestor::*[contains(@class,"cal-dr-ligne")][1]').innerText())} »`)
    expect(bruts, 'aucune clé ni JSON brut').toBeNull()

    await appliquer.click()
    await expect(page.getByTestId('acal405-message')).toContainText('6 valeurs appliquées', T)
    await capture(page, 'ACAL1311-apres-remplir')
    const ecrit = await py(`${SOCIETE}\nsortie(p.simulation)`)
    for (const cle of VIDES) expect(ecrit[cle]?.valeur ?? null, `${cle} écrit`).not.toBeNull()
    for (const cle of SAISIS) expect(ecrit[cle].reference, `${cle} intact`).toBe('cloud8-J saisi')
    await page.reload()
    await expect(page.getByTestId('acal405-appliquer')).toBeVisible(T)
    for (const cle of VIDES) await expect(page.getByTestId(`acal405-etat-${cle}`)).toContainText('Posée par le profil')
    for (const cle of SAISIS) await expect(page.getByTestId(`acal405-etat-${cle}`)).toContainText('Déjà renseigné par vous')
    await capture(page, 'ACAL1311-rouvert-page', { fullPage: true })
    await page.getByTestId('acal405-saisir-main').click()
    await page.waitForURL(/\/calepinage\/reglages(\?|#|$)/)
  } finally {
    await py(`import json
${SOCIETE}
p.simulation = json.loads(${J(J(avant))})
p.save(update_fields=['simulation'])
sortie(1)`)
    const remis = await py(`${SOCIETE}\nsortie(p.simulation)`)
    console.log(`[1311] réglages remis à l'identique : ${J(remis) === J(avant)}`)
  }
})

// ═══════════════════════════ ACAL1280 ═══════════════════════════
const TAILLES = [12, 13, 14, 15, 16, 20, 28, 40]
const PIECES = '.cal-tuile, .cal-segmente button, .cal-bouton-or, .cal-bouton-marine'
const mesurer = (page) => page.locator(PIECES).evaluateAll((els) => els.filter((e) => e.checkVisibility({ visibilityProperty: true })).map((e) => { // le gabarit invisible (aria-hidden) n'est pas une pièce
  e.scrollIntoView({ block: 'nearest' })
  const r = e.getBoundingClientRect(), s = getComputedStyle(e)
  // La cible réelle au doigt : on sonde depuis le centre tant que le point touche la pièce (les débords en pseudo-élément comptent).
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2
  const touche = (dx, dy) => { const t = document.elementFromPoint(cx + dx, cy + dy); return !!t && (t === e || e.contains(t)) }
  const jusqua = (sx, sy) => { let n = 0; while (n < 400 && touche(sx * (n + 1), sy * (n + 1))) n += 1; return n }
  const cible = touche(0, 0) ? { cw: jusqua(-1, 0) + jusqua(1, 0) + 1, ch: jusqua(0, -1) + jusqua(0, 1) + 1 } : null
  const tailles = [...new Set([e, ...e.querySelectorAll('*')].filter((n) => [...n.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())).map((n) => parseFloat(getComputedStyle(n).fontSize)))]
  const html = cible ? null : `${e.outerHTML.slice(0, 200)} | visibility=${s.visibility} opacity=${s.opacity} x=${Math.round(r.x)} y=${Math.round(r.y)} dessus=${document.elementFromPoint(cx, cy)?.outerHTML.slice(0, 120)}`
  return { html, classe: e.className.split(' ')[0] || e.parentElement.className.split(' ')[0], texte: e.innerText.replace(/\s+/g, ' ').slice(0, 30), w: Math.round(r.width), h: Math.round(r.height), cible, tailles, fond: s.backgroundColor, encre: s.color, inactif: e.disabled, tab: e.tabIndex }
}))

etape('P76.pieces-coque', ['ACAL1280'], async ({ page, context, suivi }) => {
  test.setTimeout(900_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await carteRefusee(context, suivi)
  suivi.attendre(/\/calepinages\/\d+\/simuler\//, 409)
  const cal = await preparer(page)
  await ouvrirAtelier(page, cal.id)
  const etapes = await page.locator('[data-testid^="cal-etape-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid').replace('cal-etape-', '')).filter((c) => ['toit', 'panneaux', 'electrique', 'resultats', 'documents'].includes(c)))
  console.log(`[1280] étapes ${J(etapes)}`)
  const ecarts = [], vus = new Set()
  for (const cle of etapes) {
    await versEtape(page, cle)
    const clair = await stable(() => mesurer(page))
    await capture(page, `ACAL1280-${cle}-clair`)
    await page.evaluate(() => document.documentElement.classList.add('dark'))
    await rendu(page)
    const sombre = await mesurer(page)
    await capture(page, `ACAL1280-${cle}-sombre`)
    await page.evaluate(() => document.documentElement.classList.remove('dark'))
    console.log(`[1280] ${cle} : ${J(clair.map(({ classe, texte, w, h, cible, tailles }) => [classe, texte, w, h, cible && [cible.cw, cible.ch], tailles]))}`)
    const changes = clair.filter((c, i) => sombre[i] && (sombre[i].fond !== c.fond || sombre[i].encre !== c.encre)).length
    clair.filter((c) => c.html).forEach((c) => console.log(`[1280] ${cle} non touchée au centre : ${c.html}`))
    console.log(`[1280] ${cle} : ${changes}/${clair.length} pièces changent de fond ou d'encre en sombre`)
    for (const c of clair) {
      vus.add(c.classe)
      // Bouton désactivé ou couvert au centre : la sonde ne le touche pas, on retient sa boîte.
      const cw = c.cible?.cw ?? c.w, ch = c.cible?.ch ?? c.h
      if (cw < 44 || ch < 44) ecarts.push(`${cle} : ${c.classe} « ${c.texte} » boîte ${c.w}×${c.h}, cible ${cw}×${ch} < 44`)
      for (const t of c.tailles) if (!TAILLES.includes(t)) ecarts.push(`${cle} : ${c.classe} « ${c.texte} » taille ${t} px`)
      if (!c.inactif && c.tab < 0) ecarts.push(`${cle} : ${c.classe} « ${c.texte} » hors tabulation`)
    }
  }
  console.log(`[1280] pièces vues : ${J([...vus])}`)

  // Clavier : on tabule réellement jusqu'à une pièce de chaque sorte, on lit le focus, on l'active.
  await ouvrirAtelier(page, cal.id)
  const atteintes = {}
  for (const cle of etapes) {
    await versEtape(page, cle)
    await rendu(page)
    for (let i = 0; i < 80; i += 1) {
      await page.keyboard.press('Tab')
      const f = await page.evaluate((sel) => {
        const e = document.activeElement
        if (!e?.matches?.(sel)) return null
        const s = getComputedStyle(e)
        const sorte = e.matches('.cal-segmente button') ? 'segmente' : e.className.split(' ')[0]
        return { sorte, texte: e.innerText.replace(/\s+/g, ' ').slice(0, 30), contour: s.outlineStyle === 'none' ? null : `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`, ombre: s.boxShadow }
      }, PIECES)
      if (f && !atteintes[f.sorte]) {
        atteintes[f.sorte] = f
        await capture(page, `ACAL1280-focus-${f.sorte}`)
        if (!f.contour && f.ombre === 'none') ecarts.push(`${f.sorte} : aucun focus visible`)
      }
    }
  }
  // Clavier : activer pour de bon — on tabule jusqu'au segment « 3D » puis « Plan » ; Entrée puis Espace les choisissent.
  await ouvrirAtelier(page, cal.id)
  await versEtape(page, 'toit')
  for (const [libelle, touche] of [['3D', 'Enter'], ['Plan', 'Space']]) {
    const segment = page.locator('.cal-segmente button', { hasText: new RegExp(`^${libelle}$`) }).first()
    await expect(segment).toHaveAttribute('aria-pressed', 'false')
    let atteint = false
    for (let i = 0; i < 120 && !atteint; i += 1) {
      await page.keyboard.press('Tab')
      atteint = await segment.evaluate((e) => e === document.activeElement)
    }
    expect(atteint, `segment ${libelle} atteint au clavier`).toBe(true)
    await page.keyboard.press(touche)
    await expect(segment, `segment ${libelle} activé par ${touche}`).toHaveAttribute('aria-pressed', 'true')
  }
  console.log('[1280] activation clavier : 3D par Entrée, Plan par Espace')
  console.log(`[1280] atteintes au clavier : ${J(atteintes)}`)
  ecrire('P76-ACAL1280-mesures.txt', [`pièces vues : ${[...vus].join(', ')}`, `clavier : ${J(atteintes)}`, ...ecarts].join('\n'))
  expect(Object.keys(atteintes).length, 'au moins une pièce atteinte au clavier').toBeGreaterThan(0)
  expect(ecarts).toEqual([])
})
