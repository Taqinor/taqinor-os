// Acceptation en direct — groupe ACAL, onzième lot, lane « documents » (pile locale) :
//   ACAL2154 (carte du plan DXF avec et sans affectation de chaînes), ACAL2161 (rapport d'ombrage : une seule
//   échelle ; carte jointe avant le 05/12/2026 23:24 UTC non imprimée, motif), ACAL2162 (cote sans place sortie du
//   cadre, trait de rappel), ACAL2172 (légende du plan de pose en toutes lettres), ACAL2174 (rapport d'étude : état
//   en cours / prêt / échec, « Relancer » sur échec seulement).
// PVGIS est bouchonné côté serveur : aucun chiffre de production n'est asserté ici.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { test, expect } from '@playwright/test'
import { groupe } from './_oracles.js'
import { py, fermerDjangoApresTout } from './_django.js'
import { RACINE } from './_enregistrement.js'
import { API_DJANGO, assurerSessionPage, lireJson, textePdf } from '../helpers.js'

const etape = groupe('ACAL', ['ACAL2154', 'ACAL2161', 'ACAL2162', 'ACAL2172', 'ACAL2174'])
fermerDjangoApresTout()
test.describe.configure({ timeout: 900_000 })
test.use({ viewport: { width: 1440, height: 900 }, actionTimeout: 60_000 })

const INIT = () => {
  try { localStorage.setItem('taqinor-pwa-install-dismissed', '1') } catch { /* ignore */ }
  try { localStorage.setItem('taqinor:welcome:seen:v1', '1') } catch { /* ignore */ }
  // `__builderApi()` : l'API publique de l'atelier 3D, retrouvée sur l'arbre React (sonde d'acal10).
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
test.beforeEach(async ({ page }) => { await page.addInitScript(INIT); await assurerSessionPage(page) })

const CAL = `${API_DJANGO}/calepinage`
const T = { timeout: 180_000 }
const J = (x) => JSON.stringify(x)
const SOC = `U.objects.get(username='demo_admin').company`
const BUREAU = { width: 1440, height: 900 }
const TELEPHONE = { width: 390, height: 844 }
const CAPTURES = join(RACINE, 'docs/audits/acceptation/ACAL/captures')
mkdirSync(CAPTURES, { recursive: true })
const capture = (page, nom) => page.screenshot({ path: join(CAPTURES, `${nom}.png`) })

// ── Documents de toit ─────────────────────────────────────────────────────────────────────────────────────────────
const PIN = { lat: 33.5731, lng: -7.5898 }
// Module du kit « villa 720 » (panelWatt 720) : 2,384 × 1,303 m.
const LONG = 2.384
const COURT = 1.303
/** Un pan rectangulaire sud 15° de `l` × `h` mètres, `colonnes` × `rangees` modules portrait à (ox, oy) du coin
 *  sud-ouest. */
function toit(l, h, colonnes, rangees, ox, oy, extra = {}) {
  const mLat = 111320
  const mLng = 111320 * Math.cos((PIN.lat * Math.PI) / 180)
  const pt = (x, y) => [PIN.lng + (x - l / 2) / mLng, PIN.lat + (y - h / 2) / mLat]
  const panels = []
  for (let i = 0; i < colonnes; i += 1) {
    for (let j = 0; j < rangees; j += 1) {
      panels.push({
        cx: Math.round((ox + COURT * (i + 0.5)) * 1000) / 1000,
        cy: Math.round((oy + LONG * (j + 0.5)) * 1000) / 1000,
        orient: 'portrait', n: panels.length + 1,
      })
    }
  }
  return {
    version: 2, panelWatt: 720, pin: PIN, activeAreaId: 'z1',
    zones: [{
      id: 'z1', label: 'PAN-SUD', vertices: [pt(0, 0), pt(l, 0), pt(l, h), pt(0, h)], pitchDeg: 15,
      facingAzimuthDeg: 180,
      geometry: {
        count: panels.length, azimuthDeg: 180, tiltDeg: 15, family: 'surimposition', panelOrientation: 'portrait',
        origin: pt(0, 0), panels,
      },
    }],
    ...extra,
  }
}
/** Retraits ordinaires : aucune cote à sortir du cadre. */
const toitMarges = () => toit(3.306, 5.788, 2, 2, 0.3, 0.56)
/** Champ au contact du coin : la cote Sud n'a pas de place dans le dessin (cas de `pan_grille`, test_cal211). */
const toitSerre = () => toit(3.04, 6.76, 2, 2, 0, 0)
/** Un toit plus grand, pour la chaîne électrique : 2 × 5 modules. */
const toitChaines = (extra = {}) => toit(6, 13.5, 2, 5, 1, 0.8, extra)

// ── Données ───────────────────────────────────────────────────────────────────────────────────────────────────────
const marque = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`.toUpperCase()
async function calepinageAvec(tag, layout) {
  const m = marque()
  return py(`import json
from decimal import Decimal as D
from apps.crm.models import Lead
from apps.calepinage.models import Calepinage
from apps.ventes.domain.geometrie import layout_hash
co = ${SOC}
lead = Lead.objects.create(company=co, nom='cloud8-A ${tag} ${m}', ville='Casablanca', type_installation='residentiel', facture_hiver=D('3000'))
lay = json.loads(${J(J(layout))})
c = Calepinage.objects.create(company=co, lead_id=lead.pk, titre='cloud8-A ${tag} ${m}', roof_layout=lay, layout_hash=layout_hash(lay))
sortie({'id': c.pk, 'lead': lead.pk})`)
}
async function nettoyer(page, ...cals) {
  await page.goto('about:blank')
  await reglagesMeteo('retirer')
  const ids = cals.filter(Boolean).map((c) => Number(c.id))
  if (!ids.length) return
  await py(`from apps.crm.models import Lead
from apps.calepinage.models import Calepinage
for c in Calepinage.objects.filter(pk__in=${J(ids)}):
    lead = c.lead_id
    try:
        c.delete()
        Lead.objects.filter(pk=lead).delete()
    except Exception as e:
        print('nettoyage', c.pk, e)
sortie(1)`)
}
async function designerMateriel(id) {
  const r = await py(`from apps.calepinage.models import Calepinage
from apps.calepinage.services.chaines import CHAMPS_MODULE, CHAMPS_ONDULEUR
from apps.calepinage.services.electrique import enregistrer_entree
from apps.stock.selectors import produits_par_type_fiche_qs
from apps.stock.selectors_fiche_technique import produits_modules_qs, specs_for_produit
c = Calepinage.objects.get(pk=${Number(id)})
def premier(qs, champs):
    for p in qs:
        if 'cloud8' in p.nom:  # le catalogue de démonstration seul (jamais les produits temporaires d'une autre lane)
            continue
        s = specs_for_produit(p) or {}
        if all(s.get(cle) not in (None, '') for cle, _ in champs):
            return {'id': p.pk, 'nom': p.nom}
    return None
module = premier(produits_modules_qs(c.company), CHAMPS_MODULE)
onduleur = premier(produits_par_type_fiche_qs(c.company, 'onduleur'), CHAMPS_ONDULEUR)
if module and onduleur:
    enregistrer_entree(c, {'module_produit': module['id'], 'onduleur_produit': onduleur['id']},
                       user=U.objects.get(username='demo_admin'))
sortie({'module': module, 'onduleur': onduleur})`)
  expect(r?.module && r?.onduleur, `catalogue de démonstration : ${J(r)}`).toBeTruthy()
  return r
}
/** Simulation par sa vraie route ; le worker local exécute la tâche. */
async function simuler(request, id) {
  // Réglages société PARTAGÉS : les clés posées restent le temps de l'étape (un résultat se lit contre elles) et
  // nettoyer() retire celles de cette lane, elles seules.
  return simulerAvecReglages(request, id)
}
/** Mode météo et fenêtre d'années : sans valeur publiée ni profil de départ ; posés seulement s'ils sont VIDES. */
async function reglagesMeteo(geste) {
  await py(`from apps.calepinage.models import ParametresCalepinage
p = ParametresCalepinage.objects.filter(company=${SOC}).order_by('id').first()
sim = dict(p.simulation or {})
for cle, val in (('mode_meteo', 'pluriannuel'), ('fenetre_annees', '2020-2020')):
    if ${J(geste)} == 'poser' and not (sim.get(cle) or {}).get('valeur'):
        sim[cle] = {'valeur': val, 'source': 'societe', 'reference': 'cloud8-A'}
    elif ${J(geste)} == 'retirer' and (sim.get(cle) or {}).get('reference') == 'cloud8-A':
        del sim[cle]
ParametresCalepinage.objects.filter(pk=p.pk).update(simulation=sim)
sortie(1)`)
}
async function simulerAvecReglages(request, id) {
  await reglagesMeteo('poser')
  const r = await request.post(`${CAL}/calepinages/${id}/simuler/`, { ...T, data: { forcer: true } })
  const accuse = await r.json().catch(() => ({}))
  expect(r.status(), `POST simuler/ → ${J(accuse).slice(0, 500)}`).toBe(202)
  let job
  await expect.poll(async () => {
    job = await lireJson(await request.get(`${CAL}/moteur/resultat/${accuse.job_id}/`, T), 'job')
    return ['done', 'failed'].includes(job.statut)
  }, { timeout: 300_000, intervals: [2000] }).toBe(true)
  expect(job.statut, `job de simulation : ${J(job).slice(0, 600)}`).toBe('done')
  return lireJson(await request.get(`${CAL}/calepinages/${id}/resultat/`, T), `resultat/ de ${id}`)
}

// ── Gestes et lecture des pièces ──────────────────────────────────────────────────────────────────────────────────
/** Clique un bouton de téléchargement et rend les octets du fichier que le navigateur reçoit. */
async function telecharger(page, bouton, nom) {
  const attendu = page.waitForEvent('download', { timeout: 300_000 })
  await bouton.click()
  const fichier = await attendu
  const octets = readFileSync(await fichier.path())
  console.log(`[${nom}] téléchargé : ${fichier.suggestedFilename()} (${octets.length} octets)`)
  return { octets, nomFichier: fichier.suggestedFilename() }
}
const aplat = (t) => t.replace(/\s+/g, ' ')
/** Texte, et capture « à l'œil » de chaque page (pdftoppm), à côté des captures d'écran. */
async function lirePdf(octets, nom, testInfo, { images = true } = {}) {
  expect(octets.subarray(0, 4).toString('latin1'), `${nom} est un PDF`).toBe('%PDF')
  const texte = aplat(await textePdf(octets))
  writeFileSync(join(CAPTURES, `${nom}.txt`), `${texte}\n`)
  if (images) {
    const brouillon = testInfo.outputPath(`${nom}.pdf`)
    writeFileSync(brouillon, octets)
    execFileSync('pdftoppm', ['-png', '-r', '80', brouillon, join(CAPTURES, `${nom}-page`)])
  }
  return texte
}
/** Les textes POSITIONNÉS (mm depuis le haut-gauche) et les pointillés de la page « … — plan de pose » du pan. */
async function pageDePan(octets) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const doc = await pdfjs.getDocument({ data: new Uint8Array(octets), useSystemFonts: true, disableFontFace: true }).promise
  const MM = 25.4 / 72
  for (let i = 1; i <= doc.numPages; i += 1) {
    const page = await doc.getPage(i)
    const contenu = await page.getTextContent()
    if (!aplat(contenu.items.map((it) => it.str).join(' ')).includes('PAN-SUD — plan de pose')) continue
    const vue = page.getViewport({ scale: 1 })
    const textes = contenu.items.filter((it) => it.str.trim()).map((it) => ({
      t: it.str.trim(),
      x: Math.round(it.transform[4] * MM * 10) / 10,
      y: Math.round((vue.height - it.transform[5]) * MM * 10) / 10,
      tourne: Math.abs(it.transform[1]) > 0.01,
    }))
    const ops = await page.getOperatorList()
    const pointilles = ops.fnArray
      .map((fn, k) => (fn === pdfjs.OPS.setDash ? Array.from(ops.argsArray[k][0]) : null))
      .filter((d) => d && d.length)
    return { numero: i, textes, pointilles, largeurMm: vue.width * MM }
  }
  throw new Error('aucune page « PAN-SUD — plan de pose » dans le PDF')
}
const estRappel = (d) => d.length === 2 && d.every((v) => Math.abs(v - 0.8) < 0.05 || Math.abs(v - 2.268) < 0.05)

async function ouvrirDocuments(page, id, { expert = false } = {}) {
  await page.goto(`/calepinage/${id}?onglet=documents${expert ? '&mode=expert' : ''}`)
}
const carte = (page, cle) => page.locator(`[data-testid="cal-docs-carte"][data-document="${cle}"]`)

/** Les valeurs de l'attribut CHAINE des blocs d'un DXF ASCII. */
function chainesDuDxf(octets) {
  const lignes = octets.toString('utf8').split(/\r?\n/)
  const valeurs = []
  let type = null
  let valeur = null
  let etiquette = null
  const clore = () => {
    if (type === 'ATTRIB' && etiquette === 'CHAINE') valeurs.push((valeur || '').trim())
    valeur = null
    etiquette = null
  }
  for (let i = 0; i + 1 < lignes.length; i += 2) {
    const code = lignes[i].trim()
    const v = lignes[i + 1]
    if (code === '0') { clore(); type = v.trim() } else if (code === '1') valeur = v
    else if (code === '2') etiquette = v.trim()
  }
  clore()
  return valeurs
}

// ════════════════════════════════════════════════════════════════════════════
// ACAL2154 — sans affectation : la carte dit que les chaînes manquent et quoi faire ; le DXF n'en porte aucune.
// ════════════════════════════════════════════════════════════════════════════
etape('L73.2154-SANS', ['ACAL2154'], async ({ page }) => {
  const cal = await calepinageAvec('2154 sans', toitChaines())
  try {
    const servi = page.waitForResponse((r) => new URL(r.url()).pathname.endsWith(`/calepinages/${cal.id}/sorties/`), T)
    await ouvrirDocuments(page, cal.id)
    const inventaire = await lireJson(await servi, 'sorties/')
    expect(inventaire.dxf_porte_les_chaines, 'la liste des sorties sert la clé').toBe(false)
    console.log(`[2154 sans] cause=${inventaire.dxf_sans_chaines_cause} motif=${J(inventaire.dxf_sans_chaines_motif)}`)
    const c = carte(page, 'dxf')
    await expect(c).toBeVisible(T)
    await expect(c, 'la carte ne promet pas la chaîne').not.toContainText('et sa chaîne')
    const avis = page.getByTestId('cal-docs-avis-dxf')
    await expect(avis, 'la carte dit que les chaînes manquent').toContainText(/chaîne/i)
    console.log(`[2154 sans] avis lu : « ${await avis.innerText()} »`)
    const geste = c.locator('[data-testid="cal-docs-affecter"], [data-testid="cal-docs-regler-chaines"]')
    await expect(geste, 'la carte offre le geste à faire').toHaveCount(1)
    console.log(`[2154 sans] geste offert : « ${await geste.innerText()} »`)
    await c.scrollIntoViewIfNeeded()
    await capture(page, 'ACAL2154-sans-affectation')
    const { octets } = await telecharger(page, page.getByTestId('cal-docs-telecharger-dxf'), '2154 sans')
    const chaines = chainesDuDxf(octets)
    console.log(`[2154 sans] attributs CHAINE du DXF : ${J(chaines)}`)
    expect(chaines.filter(Boolean), 'aucune chaîne dans le DXF').toEqual([])
    await geste.click()
    await expect(page, 'le geste mène à une autre étape').not.toHaveURL(/onglet=documents/)
  } finally {
    await nettoyer(page, cal)
  }
})

etape('L73.2154-AVEC', ['ACAL2154'], async ({ page }) => {
  const cal = await calepinageAvec('2154 avec', toitChaines())
  try {
    await designerMateriel(cal.id)
    await simuler(page.request, cal.id)
    // Désigner le matériel met une relance de la conception en file : attendre qu'elle soit finie.
    await expect.poll(async () => (await lireJson(await page.request.get(`${CAL}/calepinages/${cal.id}/sorties/`, T), 'sorties/'))
      .dxf_sans_chaines_cause, { message: 'la relance de la conception se termine', timeout: 240_000, intervals: [3000] })
      .not.toBe('en_recalcul')
    const servi = page.waitForResponse((r) => new URL(r.url()).pathname.endsWith(`/calepinages/${cal.id}/sorties/`), T)
    await ouvrirDocuments(page, cal.id)
    const inventaire = await lireJson(await servi, 'sorties/')
    console.log(`[2154 avec] porte=${inventaire.dxf_porte_les_chaines} cause=${inventaire.dxf_sans_chaines_cause} motif=${J(inventaire.dxf_sans_chaines_motif)}`)
    expect(inventaire.dxf_porte_les_chaines, 'affectation publiée : la clé servie est vraie').toBe(true)
    const c = carte(page, 'dxf')
    await expect(c).toContainText('avec son pan et sa chaîne', T)
    await expect(page.getByTestId('cal-docs-avis-dxf')).toHaveCount(0)
    await c.scrollIntoViewIfNeeded()
    await capture(page, 'ACAL2154-avec-affectation')
    const { octets } = await telecharger(page, page.getByTestId('cal-docs-telecharger-dxf'), '2154 avec')
    const chaines = chainesDuDxf(octets)
    console.log(`[2154 avec] attributs CHAINE du DXF : ${J(chaines)}`)
    expect(chaines.filter(Boolean).length, 'le DXF porte les chaînes, comme la carte le dit').toBeGreaterThan(0)
  } finally {
    await nettoyer(page, cal)
  }
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL2172 — la légende dit Nord / Sud / Est / Ouest, le dessin garde la lettre ; bureau puis 390 × 844.
// ════════════════════════════════════════════════════════════════════════════
async function legendeEnToutesLettres(page, testInfo, taille, variante) {
  await page.setViewportSize(taille)
  const cal = await calepinageAvec(`2172 ${variante}`, toitMarges())
  try {
    await ouvrirDocuments(page, cal.id)
    const bouton = page.getByTestId('cal-docs-telecharger-plan_pose')
    await expect(bouton).toBeEnabled(T)
    await bouton.scrollIntoViewIfNeeded()
    await capture(page, `ACAL2172-${variante}`)
    const { octets } = await telecharger(page, bouton, `2172 ${variante}`)
    const texte = await lirePdf(octets, `ACAL2172-${variante}-plan-pose`, testInfo)
    const p = await pageDePan(octets)
    console.log(`[2172 ${variante}] page ${p.numero} : ${J(p.textes)}`)
    for (const mot of ['Nord', 'Sud', 'Est', 'Ouest']) {
      expect(texte, `légende « ${mot} : … m »`).toMatch(new RegExp(`${mot} : \\d+,\\d{2} m`))
    }
    expect(texte, 'aucune lettre seule en légende').not.toMatch(/(^| )[NSEO] : \d/)
    for (const [lettre, mot] of [['N', 'Nord'], ['S', 'Sud'], ['E', 'Est'], ['O', 'Ouest']]) {
      const ligne = p.textes.find((i) => i.t.startsWith(`${mot} : `))
      expect(ligne, `ligne « ${mot} » sur la page du pan`).toBeTruthy()
      expect(ligne.x, `« ${mot} » est dans la colonne de la légende`).toBeGreaterThan(214 - 1)
      const dessin = p.textes.filter((i) => i.t === lettre && i.x < 214)
      expect(dessin.length, `la lettre seule « ${lettre} » reste sur le dessin`).toBeGreaterThanOrEqual(1)
      const valeur = ligne.t.split(' : ')[1]
      expect(p.textes.filter((i) => i.t === valeur && i.x < 214).length,
        `${mot} : la valeur de la légende (${valeur}) est aussi la cote du dessin`).toBeGreaterThanOrEqual(1)
    }
    expect(p.pointilles.filter(estRappel), 'témoin : retraits ordinaires, aucun trait de rappel').toHaveLength(0)
  } finally {
    await nettoyer(page, cal)
  }
}
etape('L73.2172-BUREAU', ['ACAL2172'], async ({ page }) => {
  await legendeEnToutesLettres(page, test.info(), BUREAU, 'bureau')
})
etape('L73.2172-TEL', ['ACAL2172'], async ({ page }) => {
  await legendeEnToutesLettres(page, test.info(), TELEPHONE, 'telephone')
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL2162 — cote sans place libre : elle sort du cadre du dessin, garde sa valeur et son trait de rappel.
// ════════════════════════════════════════════════════════════════════════════
etape('L73.2162', ['ACAL2162'], async ({ page }) => {
  const cal = await calepinageAvec('2162 serré', toitSerre())
  try {
    await ouvrirDocuments(page, cal.id)
    const bouton = page.getByTestId('cal-docs-telecharger-plan_pose')
    await expect(bouton).toBeEnabled(T)
    await bouton.scrollIntoViewIfNeeded()
    await capture(page, 'ACAL2162-ecran')
    const { octets } = await telecharger(page, bouton, '2162')
    const texte = await lirePdf(octets, 'ACAL2162-plan-pose', test.info())
    const p = await pageDePan(octets)
    console.log(`[2162] page ${p.numero} (${p.largeurMm} mm) : ${J(p.textes)} pointillés=${J(p.pointilles)}`)
    const sud = p.textes.find((i) => i.t.startsWith('Sud : '))
    expect(sud?.t, 'la légende dit le retrait Sud').toMatch(/^Sud : \d+,\d{2} m$/)
    const valeur = sud.t.split(' : ')[1]
    const cote = p.textes.find((i) => i.t === valeur && i.tourne && i.x < 214)
    expect(cote, `la cote « ${valeur} » est sur le dessin, pas seulement dans la légende`).toBeTruthy()
    const lettre = p.textes.find((i) => i.t === 'S' && i.x < 214)
    expect(lettre, 'sa lettre S la suit').toBeTruthy()
    // Sortie du cadre : la valeur est à gauche du pan (bord ouest à 74,7 mm sur la feuille).
    expect(cote.x, 'valeur hors du contour du pan (à gauche de son bord ouest)').toBeLessThan(74.7)
    expect(p.pointilles.filter(estRappel).length, 'un trait de rappel pointillé est tracé').toBeGreaterThanOrEqual(1)
    // « Aucune cote dans la légende » (ACAL2162) est lu comme son test serveur le dit : aucune cote DESSINÉE (valeur
    // tournée, lettre seule ; le « N » de la flèche du nord n'en est pas une) dans la colonne de la légende. La ligne de texte « Sud : 0,04 m » de la
    // légende, elle, est la liste en toutes lettres qu'exige ACAL2172 : les deux specs affirment la même feuille.
    expect(p.textes.filter((i) => i.x >= 214 && (i.tourne || /^[SEO]$/.test(i.t))), 'aucune cote dessinée ni lettre seule dans la colonne de la légende').toEqual([])
    expect(texte.split(valeur).length - 1, 'la valeur : une fois sur le dessin (cote), une fois dans la liste en toutes lettres (ACAL2172)').toBe(2)
  } finally {
    await nettoyer(page, cal)
  }
})

// ════════════════════════════════════════════════════════════════════════════
// ACAL2174 — préparation : en cours → prêt ; échec → « Relancer » ; bureau puis 390 × 844.
// ════════════════════════════════════════════════════════════════════════════
async function sectionsDuRapport(valeur) {
  return py(`import json
from apps.calepinage.models import ParametresCalepinage
co = ${SOC}
p = ParametresCalepinage.objects.filter(company=co).order_by('id').first()
if p is None:
    p = ParametresCalepinage.objects.create(company=co)
avant = p.documents
ParametresCalepinage.objects.filter(pk=p.pk).update(documents=json.loads(${J(J(valeur))}))
sortie(avant)`)
}

async function rapportEtude(page, suivi, taille, variante) {
  await page.setViewportSize(taille)
  const cal = await calepinageAvec(`2174 ${variante}`, toitChaines())
  const etats = []
  page.on('response', async (r) => {
    if (!/\/rapport-etude\.pdf\/?$/.test(new URL(r.url()).pathname)) return
    etats.push({ statut: r.status(), corps: r.status() === 200 ? 'pdf' : await r.text().catch(() => '?') })
  })
  try {
    await designerMateriel(cal.id)
    await simuler(page.request, cal.id)
    await ouvrirDocuments(page, cal.id)
    const bouton = page.getByTestId('cal-docs-telecharger-rapport_etude')
    await expect(carte(page, 'rapport_etude')).toContainText('Rapport', T)
    await expect(bouton).toBeEnabled({ timeout: 60_000 }).catch(async (e) => {
      console.log(`[2174 ${variante}] carte non téléchargeable : « ${aplat(await carte(page, 'rapport_etude').innerText())} »`)
      throw e
    })
    const relancer = page.getByTestId('cal-docs-attente-relancer')

    // Échec réel : un réglage société de sections que le rendu refuse (posé le temps d'un essai, puis rendu).
    suivi.attendre(/\/rapport-etude\.pdf/, 409)
    const avant = await sectionsDuRapport({ rapport_etude: { sections: ['section_inconnue_cloud8'] } })
    try {
      await bouton.click()
      await expect(relancer, 'sur un échec, « Relancer » est offert').toBeVisible({ timeout: 300_000 })
      await carte(page, 'rapport_etude').scrollIntoViewIfNeeded()
      await capture(page, `ACAL2174-echec-${variante}`)
      console.log(`[2174 ${variante}] carte en échec : « ${aplat(await carte(page, 'rapport_etude').innerText())} »`)
    } finally {
      await sectionsDuRapport(avant)
    }
    console.log(`[2174 ${variante}] réponses (échec) : ${J(etats)}`)
    expect(etats[0]?.statut, 'la route répond tout de suite « en cours »').toBe(202)
    expect(etats[0]?.corps).toContain('en_cours')
    expect(etats.at(-1)?.statut, 'puis l’échec est servi').toBe(409)

    // « Relancer » : en cours (sans « Relancer ») puis prêt, le fichier se télécharge.
    etats.length = 0
    const attendu = page.waitForEvent('download', { timeout: 300_000 })
    await relancer.click()
    await expect(page.getByTestId('cal-docs-attente'), 'l’écran dit que la préparation est en cours').toBeVisible()
    await expect(relancer, 'en cours : pas de « Relancer »').toHaveCount(0)
    await capture(page, `ACAL2174-en-cours-${variante}`)
    const fichier = await attendu
    const octets = readFileSync(await fichier.path())
    await expect(page.getByTestId('cal-docs-attente')).toHaveCount(0)
    await expect(relancer, 'prêt : pas de « Relancer »').toHaveCount(0)
    await capture(page, `ACAL2174-pret-${variante}`)
    console.log(`[2174 ${variante}] réponses (relance) : ${J(etats.map((e) => e.statut))} ; fichier ${fichier.suggestedFilename()} ${octets.length} octets`)
    expect(etats[0]?.statut, 'relance : « en cours » d’abord').toBe(202)
    expect(etats.at(-1)?.statut, 'puis « prêt »').toBe(200)
    const texte = await lirePdf(octets, `ACAL2174-${variante}-rapport`, test.info(), { images: false })
    expect(texte, 'le rapport est celui de ce calepinage').toContain(`cloud8-A 2174 ${variante}`)
  } finally {
    await nettoyer(page, cal)
  }
}
etape('L73.2174-BUREAU', ['ACAL2174'], async ({ page, suivi }) => { await rapportEtude(page, suivi, BUREAU, 'bureau') })
etape('L73.2174-TEL', ['ACAL2174'], async ({ page, suivi }) => { await rapportEtude(page, suivi, TELEPHONE, 'telephone') })

// ════════════════════════════════════════════════════════════════════════════
// ACAL2161 — rapport d'ombrage : la carte jointe depuis le panneau porte SON échelle, le serveur n'en dessine pas de
// seconde ; une carte jointe avant le 05/12/2026 23:24 UTC n'est pas imprimée, un motif demande de la rejoindre.
// ════════════════════════════════════════════════════════════════════════════
const OMBRE = {
  id: 'shade-1', kind: 'ombre_tracee', centre: [-7.5898, 33.57296], bout: [-7.58975, 33.57296], rayonM: 2,
  hauteurM: 12, source: 'ombre_tracee',
}
const PHRASE = 'Échelle de couleur : celle imprimée dans l’image'

etape('L73.2161', ['ACAL2161'], async ({ page, context, suivi }) => {
  // Fond de carte : hors réseau ici, refus MapTiler déclaré (comme acal10).
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    const reelle = await route.fetch()
    const corps = await reelle.json()
    corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-acal11', mapboxToken: null }
    await route.fulfill({ response: reelle, json: corps })
  })
  suivi.attendre(/api\.maptiler\.com/, 403)
  await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({
    status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}',
  }))
  suivi.attendre(/\/calepinages\/\d+\/simuler\//, 409)
  const toitOmbre = toitChaines({
    shadeObstructions: [OMBRE], shading12x24: Array.from({ length: 12 }, () => Array(24).fill(0.8)),
  })
  // L'accès solaire par module (fraction), sans lequel la pièce n'est pas offerte au clic.
  toitOmbre.zones[0].geometry.solarAccess = { values: Array(10).fill(0.8) }
  const cal = await calepinageAvec('2161', toitOmbre)
  try {
    await designerMateriel(cal.id)
    await simuler(page.request, cal.id)
    await ouvrirDocuments(page, cal.id, { expert: true })
    const joindre = page.getByTestId('cal-doc-bouton-joindre-ombrage')
    await expect(joindre, 'atelier ouvert : « Joindre la carte de chaleur » est actif').toBeEnabled({ timeout: 300_000 })
    await expect.poll(() => page.evaluate(() => !!window.__builderApi?.()), T).toBe(true)
    const depot = page.waitForResponse((r) => r.request().method() === 'POST'
      && new URL(r.url()).pathname.endsWith(`/calepinages/${cal.id}/image-document/`), T)
    await joindre.click()
    expect((await depot).status(), 'image jointe').toBeLessThan(300)
    await expect(page.getByTestId('cal-doc-images-confirmation')).toBeVisible()
    await page.getByTestId('cal-doc-images').scrollIntoViewIfNeeded()
    await capture(page, 'ACAL2161-carte-jointe')

    const bouton = page.getByTestId('cal-doc-bouton-rapport_ombrage')
    await expect(bouton).toBeEnabled(T)
    const a = await telecharger(page, bouton, '2161 récente')
    const texte = await lirePdf(a.octets, 'ACAL2161-rapport-recent', test.info())
    expect(texte, 'la phrase de l’échelle de l’image').toContain(PHRASE)
    expect(texte.split('Échelle de couleur').length - 1, 'une seule mention d’échelle').toBe(1)

    // La même pièce, datée d'avant la mise en production de l'incrustation.
    await py(`import datetime
from apps.calepinage.models import Calepinage
from apps.calepinage.services.images_document import image_recente
piece = image_recente(Calepinage.objects.get(pk=${Number(cal.id)}), genre='ombrage')
type(piece).objects.filter(pk=piece.pk).update(created_at=datetime.datetime(2026, 12, 1, 12, 0, tzinfo=datetime.timezone.utc))
sortie(piece.pk)`)
    await expect(bouton).toBeEnabled(T)
    const b = await telecharger(page, bouton, '2161 ancienne')
    const ancien = await lirePdf(b.octets, 'ACAL2161-rapport-ancien', test.info())
    expect(ancien, 'motif daté').toContain('celle jointe le 01/12/2026 ne porte pas son échelle de couleur')
    expect(ancien, 'geste demandé').toContain('joignez de nouveau l’image')
    expect(ancien, 'la carte et sa phrase d’échelle ne sont pas imprimées').not.toContain(PHRASE)
  } finally {
    await nettoyer(page, cal)
  }
})
