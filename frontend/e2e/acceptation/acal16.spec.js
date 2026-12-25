// Acceptation en direct — groupe ACAL, seizième lot : les corrections du lot 74 (serveur de la branche, avant fusion).
//  1. saisies électriques dans deux onglets (R105-7) ; 2. « Quel matériel garder ? » par article (ACAL2178) ;
//  3. pans superposés (P102-01) ; 4. Résultats avec une pose non enregistrée (R104-9) ; 5. schéma d'un devis signé (P102-12).
// Le plan ne porte pas de numéro ACAL pour ces constats, hors ACAL2178 : une étape porte l'identifiant du CONSTAT.
// Gestes réels (souris, clavier). Données propres à chaque étape (préfixe « cloud8-F »), nettoyées. PVGIS est bouchonné
// côté serveur : ses nombres ne prouvent aucun nombre, seules des phrases, des états et des égalités sont jugés.
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { test, expect } from '@playwright/test'
import { groupe } from './_oracles.js'
import { py, fermerDjangoApresTout } from './_django.js'
import { RACINE } from './_enregistrement.js'
import { ADMIN, API_DJANGO, SECOND_USER, assurerSessionPage, connexionApi, fermerMomentAccueil, lireJson } from '../helpers.js'

const etape = groupe('ACAL', ['R105-7', 'ACAL2178', 'P102-01', 'R104-9', 'P102-12'])
fermerDjangoApresTout()
test.describe.configure({ timeout: 900_000 })
test.use({ viewport: { width: 1440, height: 900 }, actionTimeout: 60_000 })

/** Sondes de LECTURE posées avant le code de la page (reprises d'acal14) : `__carteAtelier()`, `__builderApi()`. */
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

const CAL = `${API_DJANGO}/calepinage`
const T = { timeout: 120_000 }
const J = (x) => JSON.stringify(x)
const j = (x) => J(J(x)) // littéral Python d'un document JSON
const plat = (t) => t.replace(/\s+/g, ' ').trim()
const marque = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`.toUpperCase()

const PIN = { lat: 33.5731, lng: -7.5898 }
const PAN_A = [[-7.5899, 33.5732], [-7.5897, 33.5732], [-7.5897, 33.5730], [-7.5899, 33.5730]]
const zone = (id, label, vertices, extra = {}) => ({
  id, label, vertices, roofType: 'pitched', pitchDeg: 15, facingAzimuthDeg: 180, facingManual: true, ...extra,
})
const unPan = () => ({ version: 2, pin: PIN, activeAreaId: 'z1', zones: [zone('z1', 'Pan A', PAN_A)] })

// ───────────────────────────── données ─────────────────────────────
/** Lead + calepinage au shell Django, avec le matériel du CATALOGUE de démonstration : créer un produit périmerait la
    conception de tous les leads et mettrait des dizaines de recalculs en file devant l'étape. */
const CATALOGUE = {
  module: 'Panneau Canadian Solar 710W',
  reseau: { A: 'Onduleur réseau Huawei 10kW Triphasé', B: 'Onduleur réseau Huawei 15kW Triphasé' },
  hybride: { A: 'Onduleur hybride Deye 10kW Triphasé', B: 'Onduleur hybride Deye 15kW Triphasé' },
  batteries: { A: 'Batterie Dyness 10 kWh', B: 'Batterie Dyness PowerBrick SC 16 kWh' },
}
async function monter(tag, layout, { hybride = false, entree = {} } = {}) {
  const m = marque()
  return py(`import json
from decimal import Decimal as D
from apps.crm.models import Lead
from apps.calepinage.models import Calepinage
from apps.stock.models import Produit
from apps.ventes.domain.geometrie import layout_hash
co = U.objects.get(username='demo_admin').company
lire = lambda nom: Produit.objects.get(company=co, nom=nom, is_archived=False)
mod = lire(${J(CATALOGUE.module)})
ond = {k: lire(nom) for k, nom in json.loads(${j(hybride ? CATALOGUE.hybride : CATALOGUE.reseau)}).items()}
bat = {k: lire(nom) for k, nom in json.loads(${j(hybride ? CATALOGUE.batteries : {})}).items()}
lead = Lead.objects.create(company=co, nom='cloud8-F ${tag} ${m}', ville='Casablanca', type_installation='residentiel', raccordement='triphase', facture_hiver=D('3000'))
lay = json.loads(${j(layout)})
c = Calepinage.objects.create(company=co, lead_id=lead.pk, titre='cloud8-F ${tag} ${m}', roof_layout=lay, layout_hash=layout_hash(lay),
    resultat={'entree_electrique': {'module_produit': mod.pk, 'onduleur_produit': ond['A'].pk, 'temperature_min_c': -5.0, 'temperature_max_c': 70.0, 'phases': 3,
        **({'batterie': {'produit': bat['A'].pk, 'packs': 1}} if bat else {}), **json.loads(${j(entree)})}})
sortie({'id': c.pk, 'lead': lead.pk, 'module': mod.pk, 'marque': '${m}', 'onduleurs': {k: {'id': p.pk, 'nom': p.nom} for k, p in ond.items()},
  'batteries': {k: {'id': p.pk, 'nom': p.nom} for k, p in bat.items()}})`)
}

async function nettoyer(c) {
  if (!c) return
  await py(`from apps.crm.models import Lead
from apps.calepinage.models import Calepinage
from apps.ventes.models import Devis
from apps.crm.models import Client
# Le client né avec le devis du lead (nommé comme lui, préfixe de cette spec) part avec lui.
clients = [k for k in Devis.objects.filter(lead_id=${Number(c.lead)}, client__nom__startswith='cloud8-F ').values_list('client_id', flat=True)]
for faire in (lambda: Calepinage.objects.filter(lead_id=${Number(c.lead)}).delete(), lambda: Devis.objects.filter(lead_id=${Number(c.lead)}).delete(),
              lambda: Lead.objects.filter(pk=${Number(c.lead)}).delete(), lambda: Client.objects.filter(pk__in=clients).delete()):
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

const DOSSIER = join(RACINE, 'docs/audits/acceptation/ACAL/captures')
async function capturer(page, nom) {
  mkdirSync(DOSSIER, { recursive: true })
  await page.screenshot({ path: join(DOSSIER, `${nom}.png`) })
}

/** Montage ACAL377 : clé carte factice servie par `design-context`, imagerie refusée (403, déclarée). */
async function carteRefusee(context, suivi) {
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    const reelle = await route.fetch()
    const corps = await reelle.json()
    corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-acal16', mapboxToken: null }
    await route.fulfill({ response: reelle, json: corps })
  })
  suivi.attendre(/api\.maptiler\.com/, 403)
  await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({
    status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}',
  }))
}

// ═════════════════════════════ 1. R105-7 — saisies électriques, deux onglets ═════════════════════════════
const lireEntree = async (request, id) => {
  const corps = await lireJson(await request.get(`${CAL}/calepinages/${id}/entree-electrique/`, T), 'entree-electrique')
  return corps.entree ?? corps.entree_electrique ?? corps
}
async function ouvrirSaisies(page, id) {
  await page.goto(`/calepinage/${id}?onglet=saisies-electriques`)
  await expect(page.getByTestId('acal153-formulaire'), 'formulaire des saisies affiché').toBeVisible({ timeout: 240_000 })
  await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {})
}
const champ = (page, cle) => page.locator(`#acal153-champ-${cle}`)
/** Saisie au clavier puis « Enregistrer les saisies » ; attend l'issue DITE par l'écran (enregistré ou conflit) et rend
    les statuts des écritures parties : un refus peut être suivi d'une seconde écriture, rapprochée. */
async function saisir(page, id, cle, valeur) {
  const statuts = []
  const noter = (r) => { if (r.request().method() === 'POST' && r.url().includes(`/calepinages/${id}/entree-electrique/`)) statuts.push(r.status()) }
  page.on('response', noter)
  const ecrit = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes(`/calepinages/${id}/entree-electrique/`), T)
  await champ(page, cle).fill(valeur)
  await page.getByTestId('acal153-enregistrer').click()
  await ecrit
  await expect(page.getByTestId('acal153-etat').filter({ hasText: 'Saisies enregistrées.' }).or(page.getByTestId('acal153-conflit')).first(), 'issue de l’écriture dite').toBeVisible(T)
  page.off('response', noter)
  return statuts
}
const ANNONCE = 'Ces réglages ont été modifiés ailleurs (autre onglet ou autre personne). Votre saisie n’est pas enregistrée.'

etape('L74.R105-7-MEME-CHAMP', ['R105-7'], async ({ page, context, suivi }) => {
  await carteRefusee(context, suivi)
  const c = await monter('MEME-CHAMP', unPan())
  suivi.attendre(/entree-electrique/, 409)
  suivi.attendre(/\/calepinages\/\d+\/simuler\//, 409)
  const page2 = suivi.surveiller(await context.newPage())
  try {
    await ouvrirSaisies(page, c.id)
    await ouvrirSaisies(page2, c.id)
    expect(await saisir(page, c.id, 'dc_m', '35.5'), 'premier onglet : enregistré').toEqual([200])
    await expect(page.getByTestId('acal153-etat')).toContainText('Saisies enregistrées.')

    // Second onglet, resté sur l'ancienne lecture : MÊME champ, autre valeur.
    const s2 = await saisir(page2, c.id, 'dc_m', '42')
    console.log(`[R105-7] écritures du second onglet : ${J(s2)}`)
    expect(s2, 'le jeton périmé est refusé').toContain(409)
    const conflit = page2.getByTestId('acal153-conflit')
    await expect(conflit).toBeVisible(T)
    console.log(`[R105-7] ${plat(await conflit.innerText())}`)
    await expect(conflit).toContainText(ANNONCE)
    await expect(conflit, 'les deux valeurs sont dites').toContainText('Longueur de liaison DC (m) : 35,5 enregistré, 42 saisi ici')
    await expect(champ(page2, 'dc_m'), 'la saisie reste à l’écran').toHaveValue('42')
    expect((await lireEntree(page.request, c.id)).dc_m, 'rien n’est écrasé en silence').toBe(35.5)
    await conflit.scrollIntoViewIfNeeded()
    await capturer(page2, 'L74-R105-7-conflit')

    await page2.getByTestId('acal153-garder').click()
    await expect(conflit).toHaveCount(0, T)
    await expect.poll(async () => (await lireEntree(page.request, c.id)).dc_m, T).toBe(42)

    // Retour au premier onglet, périmé à son tour : « Recharger » reprend la valeur enregistrée et n'écrit rien.
    expect(await saisir(page, c.id, 'dc_m', '50'), 'premier onglet périmé').toContain(409)
    await expect(page.getByTestId('acal153-conflit')).toContainText('42 enregistré, 50 saisi ici', T)
    await page.getByTestId('acal153-recharger').click()
    await expect(champ(page, 'dc_m')).toHaveValue('42')
    await expect(page.getByTestId('acal153-conflit')).toHaveCount(0)
    expect((await lireEntree(page.request, c.id)).dc_m).toBe(42)
    await page.reload()
    await expect(champ(page, 'dc_m'), 'relu après rechargement').toHaveValue('42', { timeout: 240_000 })
    await expect(page.getByTestId('acal153-retrouvees'), 'aucun brouillon résiduel').toHaveCount(0)
  } finally { await quitter(page2); await quitter(page); await nettoyer(c) }
})

etape('L74.R105-7-CHAMPS-DIFFERENTS', ['R105-7'], async ({ page, context, suivi }) => {
  await carteRefusee(context, suivi)
  const c = await monter('CHAMPS', unPan())
  suivi.attendre(/entree-electrique/, 409)
  suivi.attendre(/\/calepinages\/\d+\/simuler\//, 409)
  const page2 = suivi.surveiller(await context.newPage())
  try {
    await ouvrirSaisies(page, c.id)
    await ouvrirSaisies(page2, c.id)
    expect(await saisir(page, c.id, 'dc_m', '35.5')).toEqual([200])
    const s2 = await saisir(page2, c.id, 'ac_m', '18')
    console.log(`[R105-7] champs différents, écritures du second onglet : ${J(s2)}`)
    expect(s2, 'jeton périmé refusé, puis saisie rapprochée et enregistrée').toEqual([409, 200])
    await expect(page2.getByTestId('acal153-conflit'), 'aucune question : les champs diffèrent').toHaveCount(0)
    const e = await lireEntree(page.request, c.id)
    expect([e.dc_m, e.ac_m], 'les deux saisies sont gardées').toEqual([35.5, 18])
    await page2.reload()
    await expect(champ(page2, 'dc_m')).toHaveValue('35.5', { timeout: 240_000 })
    await expect(champ(page2, 'ac_m')).toHaveValue('18')
    await champ(page2, 'ac_m').scrollIntoViewIfNeeded()
    await capturer(page2, 'L74-R105-7-fusion')
  } finally { await quitter(page2); await quitter(page); await nettoyer(c) }
})

// ═════════════════════════════ atelier et devis (gestes repris d'acal12 et d'acal14) ═════════════════════════════
const poserMeteo = () => py(`from apps.calepinage.models import ParametresCalepinage
co = U.objects.get(username='demo_admin').company
p = ParametresCalepinage.objects.filter(company=co).first() or ParametresCalepinage.objects.create(company=co)
sim = dict(p.simulation or {})
for cle, val in (('mode_meteo', 'pluriannuel'), ('fenetre_annees', '2020-2020')):
    if not (sim.get(cle) or {}).get('valeur'):
        sim[cle] = {'valeur': val, 'source': 'societe', 'reference': 'cloud8-F'}
p.simulation = sim
p.save(update_fields=['simulation'])
sortie(1)`)
const attendreConception = (lead) => expect.poll(async () => (await py(`from apps.ventes.models import ConceptionLead
k = ConceptionLead.objects.filter(lead_id=${Number(lead)}, courante=True).order_by('-pk').first()
sortie({'n': k.pk if k else None})`)).n, { timeout: 300_000, intervals: [3000], message: 'conception du lead calculée' }).toBeTruthy()

const ENREGISTRE = /Enregistré à \d{1,2}[:h]\d{2}/
const boutonEnregistrer = (page) => page.getByTestId('cal-enregistrer-calepinage').getByRole('button', { name: /Enregistrer le calepinage/ })
/** Ouvre l'atelier et attend la scène hydratée, la carte et l'API de lecture. */
async function ouvrirAtelier(page, id, { expert = false } = {}) {
  await page.goto(`/calepinage/${id}${expert ? '?mode=expert' : ''}`)
  await expect(page.locator('#rp9-status'), '`#rp9-status` n’est plus « Chargement… »').not.toHaveText(/^Chargement/, { timeout: 240_000 })
  await expect.poll(() => page.evaluate(() => !!window.__carteAtelier?.() && !!window.__builderApi?.()), { ...T, message: 'carte et atelier prêts' }).toBe(true)
  await expect.poll(() => page.evaluate(() => window.__builderApi()?.serializeLayout?.()?.zones?.length ?? 0), { timeout: 240_000, message: 'pans du document chargés' }).toBeGreaterThan(0)
  await expect(boutonEnregistrer(page).or(page.getByTestId('cal-barre-projet').getByText(ENREGISTRE)).first(), 'état d’enregistrement écrit').toBeVisible({ timeout: 240_000 })
}
async function genererDevis(page, id, suivi) {
  suivi.attendre(new RegExp(`/calepinages/${id}/generer-devis/`), 409)
  await page.getByTestId('cal-etape-documents').click()
  const bouton = page.getByTestId('cal-generer-devis')
  await expect(bouton, 'bouton « Générer le devis » offert').toBeEnabled({ timeout: 240_000 })
  const finale = page.waitForResponse(async (r) => {
    if (r.request().method() !== 'POST' || !r.url().includes(`/calepinages/${id}/generer-devis/`)) return false
    return !(r.status() === 409 && (await r.json().catch(() => ({}))).code === 'simulation_en_cours')
  }, { timeout: 300_000 })
  await bouton.click()
  const r = await finale
  return { statut: r.status(), corps: await r.json().catch(() => ({})) }
}
const quatorzePanneaux = () => ({ version: 2, pin: PIN, activeAreaId: 'z1', zones: [zone('z1', 'Pan A', PAN_A, { neededPanels: 14, result: { count: 14, kwc: 9.94 } })] })

// ═════════════════════════════ 2. ACAL2178 — « Quel matériel garder ? » par article ═════════════════════════════
const lignesDuDevis = (c) => py(`from apps.ventes.models import Devis
noms = {${Object.entries(c.onduleurs).map(([k, p]) => `${p.id}: 'onduleur ${k}'`).join(', ')}, ${Object.entries(c.batteries).map(([k, p]) => `${p.id}: 'batterie ${k}'`).join(', ')}}
sortie([{'id': d.pk, 'reference': d.reference, 'statut': d.statut, 'total': str(d.total_ttc) if hasattr(d, 'total_ttc') else None,
  'materiel': sorted('%s%s x%g' % (noms[l.produit_id], ' (%s)' % l.variante if l.variante else '', l.quantite) for l in d.lignes.all() if l.produit_id in noms),
  'toutes': [[l.designation, str(l.quantite), l.variante or ''] for l in d.lignes.order_by('ordre', 'pk')]}
  for d in Devis.objects.filter(lead_id=${Number(c.lead)}).order_by('pk')])`)

const conceptionDuLead = (lead) => py(`from apps.ventes.models import ConceptionLead
k = ConceptionLead.objects.filter(lead_id=${Number(lead)}, courante=True).order_by('-pk').first()
sortie(k and {'pk': k.pk, 'etat': k.etat, 'economies': {o: (t.get('economies_annuelles') or {}).get('valeur') for o, t in (k.valeurs or {}).items()}})`)
/** Chronologie des appels du choix (aperçu, arbitrage, resynchronisation) : partis, répondus, abandonnés. */
function chronometrer(page) {
  const t0 = Date.now()
  const s = () => `${((Date.now() - t0) / 1000).toFixed(1)} s (${new Date().toISOString().slice(11, 19)})`
  const vise = (r) => /\/(sync-devis|apercu-resync|arbitrer-devis|generer-devis)\//.exec(r.url())?.[1]
  page.on('request', (r) => { if (vise(r)) console.log(`[reseau] ${s()} → ${r.method()} ${vise(r)}`) })
  page.on('response', (r) => { if (vise(r.request())) console.log(`[reseau] ${s()} ← ${r.status()} ${vise(r.request())}`) })
  page.on('response', async (r) => {
    if (!r.url().includes('/ecarts-devis/')) return
    const lu = await r.json().catch(() => null)
    console.log(`[reseau] ${s()} ← ${r.status()} ecarts-devis : ${lu?.ecarts?.map((e) => e.element).join('+') || 'aucun'} ; ${plat(lu?.phrase ?? lu?.onduleur_du_devis ?? '').slice(0, 120)}`)
  })
  page.on('requestfailed', (r) => { if (vise(r)) console.log(`[reseau] ${s()} ✗ ${vise(r)} ${r.failure()?.errorText}`) })
}
/** Devis brouillon né avec l'onduleur A et la batterie A ; puis B et B désignés à l'étape Électrique, à la souris. */
async function deuxEcarts({ page, context, suivi }, c) {
  chronometrer(page)
  await poserMeteo()
  await attendreConception(c.lead)
  await carteRefusee(context, suivi)
  suivi.attendre(/\/calepinages\/\d+\/simuler\//, 409)
  // Le second choix peut partir avant la fin de la relecture : 409 « document_modifie », puis l'écran rejoue seul.
  suivi.attendre(/entree-electrique/, 409)
  await ouvrirAtelier(page, c.id)
  const g = await genererDevis(page, c.id, suivi)
  expect(g.statut, `devis né (${J(g.corps).slice(0, 500)})`).toBe(201)
  const [ne, ...autres] = await lignesDuDevis(c)
  console.log(`[2178] devis né : ${J(ne)}`)
  expect(autres).toEqual([])
  expect(ne.statut).toBe('brouillon')
  expect(ne.materiel, 'le devis porte A et A (variante avec batterie)').toEqual(['batterie A (avec) x1', 'onduleur A (avec) x1'])
  await ouvrirAtelier(page, c.id)
  await page.getByTestId('cal-etape-electrique').click()
  for (const [select, produit, carte] of [['#cel-onduleur-choix', c.onduleurs.B, 'cal-elec-onduleur'], ['#cel-batterie-choix', c.batteries.B, 'cal-elec-batterie']]) {
    await expect(page.locator(select)).toBeEnabled(T)
    const poste = page.waitForResponse(async (r) => r.request().method() === 'POST' && r.url().includes(`/calepinages/${c.id}/entree-electrique/`)
      && !(r.status() === 409 && (await r.text()).includes('document_modifie')), T)
    await page.locator(select).selectOption(String(produit.id))
    expect((await poste).status()).toBeLessThan(300)
    await expect(page.getByTestId(carte).locator('.cel-choix-nom').first()).toHaveText(produit.nom, T)
  }
  expect((await lignesDuDevis(c))[0].materiel, 'aucun article ne gagne en silence').toEqual(ne.materiel)
  return ne
}

/** Un choix PAR ARTICLE, puis l'aperçu, puis la confirmation. Rend le texte de l'aperçu. */
async function choisirParArticle(page, c, choix) {
  const question = page.getByTestId('cal-ecarts-devis')
  await expect(question).toContainText('Quel matériel garder ?', T)
  const bouton = question.getByRole('button', { name: 'Garder ce choix et mettre à jour' })
  await expect(bouton, 'les deux cartes sont là').toBeVisible(T)
  await expect(bouton).toBeDisabled()
  const articles = Object.keys(choix)
  for (const [i, article] of articles.entries()) {
    const ligne = page.getByTestId(`cal-ecart-${article}`)
    await expect(ligne.getByRole('radio'), `${article} : deux cartes`).toHaveCount(2)
    await ligne.getByRole('radio', { name: choix[article] === 'devis' ? /garder le devis/ : /mettre à jour le devis/ }).check()
    if (i < articles.length - 1) await expect(bouton, 'un article reste à choisir').toBeDisabled()
  }
  await expect(bouton).toBeEnabled()
  const arbitre = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes(`/calepinages/${c.id}/arbitrer-devis/`), T)
  await bouton.click()
  const r = await arbitre
  expect(r.status(), `choix appliqué (${(await r.text()).slice(0, 300)})`).toBe(200)
  expect(JSON.parse(r.request().postData()).garde, 'un côté par article part au serveur').toEqual(choix)
}
async function confirmerApercu(page, c, nom, suivi) {
  const apercu = page.getByTestId('cal-devis-resync-apercu')
  await expect(apercu, 'l’aperçu dit ce qui change avant d’écrire').toBeVisible(T)
  const texte = plat(await apercu.innerText())
  console.log(`[2178] aperçu : ${texte}`)
  await apercu.scrollIntoViewIfNeeded()
  await capturer(page, nom)
  // « Une simulation est en cours … Réessayez dans un instant » : le geste demandé par l'écran est rejoué, cinq fois au plus.
  suivi.attendre(new RegExp(`/calepinages/${c.id}/sync-devis/`), 409)
  let essai = 0
  await expect.poll(async () => {
    essai += 1
    const sync = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes(`/calepinages/${c.id}/sync-devis/`), { timeout: 300_000 })
    const depart = Date.now()
    // Le refus referme l'aperçu : la suite se fait au bouton « Réessayer » que l'écran propose.
    await (essai === 1 ? page.getByTestId('cal-devis-resync-confirmer') : page.getByRole('button', { name: 'Réessayer', exact: true })).click()
    const r = await sync
    const corps = await r.text()
    console.log(`[2178] confirmer (essai ${essai}) → ${r.status()} en ${Math.round((Date.now() - depart) / 1000)} s ${r.status() < 300 ? '' : corps.slice(0, 200)}`)
    if (r.status() < 300) return true
    expect([r.status(), corps.includes('calepinage_occupe'), essai < 5], corps.slice(0, 400)).toEqual([409, true, true])
    await expect(page.getByText('Une simulation est en cours sur ce calepinage').first(), 'le refus est dit à l’écran').toBeVisible(T)
    return false
  }, { timeout: 1_700_000, intervals: [8000] }).toBe(true)
  return texte
}

etape('L74.2178-ONDULEUR-DEVIS-BATTERIE-CALEPINAGE', ['ACAL2178'], async (o) => {
  const { page } = o
  const c = await monter('PAR-ARTICLE', quatorzePanneaux(), { hybride: true })
  try {
    const ne = await deuxEcarts(o, c)
    // Sur le DEVIS ouvert en modification (bloc « Calepinage ») : les deux articles, avec marque/puissance/capacité, un choix chacun.
    await page.goto(`/ventes/devis/nouveau?edit=${ne.id}`)
    const question = page.getByTestId('cal-ecarts-devis')
    await expect(question).toBeVisible(T)
    const dit = plat(await question.innerText())
    console.log(`[2178] page devis : ${dit}`)
    await expect(page.getByTestId('cal-ecart-onduleur')).toContainText(c.onduleurs.A.nom)
    await expect(page.getByTestId('cal-ecart-onduleur')).toContainText(c.onduleurs.B.nom)
    await expect(page.getByTestId('cal-ecart-onduleur')).toContainText('Puissance : 15 kW')
    await expect(page.getByTestId('cal-ecart-batterie')).toContainText(c.batteries.A.nom)
    await expect(page.getByTestId('cal-ecart-batterie')).toContainText(c.batteries.B.nom)
    await expect(page.getByTestId('cal-ecart-batterie')).toContainText('Capacité nominale : 16,08 kWh')
    expect(dit, 'aucun prix').not.toMatch(/MAD|DH/)
    await question.scrollIntoViewIfNeeded()
    await capturer(page, 'L74-ACAL2178-question')
    await choisirParArticle(page, c, { onduleur: 'devis', batterie: 'calepinage' })
    const apercu = await confirmerApercu(page, c, 'L74-ACAL2178-apercu', o.suivi)
    expect(apercu, 'l’aperçu nomme la batterie gardée').toContain(c.batteries.B.nom)
    const fin = await lignesDuDevis(c)
    console.log(`[2178] devis final : ${J(fin)}`)
    expect(fin.map((d) => [d.id, d.materiel]), 'UN devis : onduleur du devis, batterie du calepinage').toEqual([[ne.id, ['batterie B (avec) x1', 'onduleur A (avec) x1']]])
    const e = await lireEntree(page.request, c.id)
    expect([e.onduleur_produit, e.batterie?.produit], 'le calepinage porte les mêmes').toEqual([c.onduleurs.A.id, c.batteries.B.id])
    // Relu après rechargement : plus aucune question, le devis nomme les deux articles gardés.
    await page.reload()
    await expect(page.getByTestId('cal-bloc-calepinage-devis')).toBeVisible(T)
    const bloc = page.getByTestId('cal-bloc-calepinage-devis')
    await bloc.scrollIntoViewIfNeeded()
    const ecarts = []
    const aJour = async (quand) => {
      let t
      const ok = await expect.poll(async () => { t = plat(await bloc.innerText()); return page.getByTestId('cal-badge-a-jour').isVisible() }, { timeout: 180_000, intervals: [3000] }).toBe(true).then(() => true, () => false)
      console.log(`[2178] ${quand} : ${t} ; conception du lead : ${J(await conceptionDuLead(c.lead))}`)
      if (!ok) ecarts.push(`${quand} : ${t}`)
      return ok
    }
    if (!await aJour('après la mise à jour')) {
      await capturer(page, 'L74-ACAL2178-encore-a-rejouer')
      // Le geste que le bloc propose : est-ce qu'il rend le devis « à jour » ?
      const second = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes(`/calepinages/${c.id}/sync-devis/`), { timeout: 300_000 })
      await bloc.getByRole('button', { name: 'Resynchroniser' }).click()
      const r2 = await second
      const corps2 = await r2.text()
      await expect(bloc.getByRole('button', { name: 'Resynchroniser' }).or(page.getByTestId('cal-badge-a-jour')).first()).toBeEnabled(T)
      console.log(`[2178] second « Resynchroniser » → ${r2.status()} ${corps2.slice(0, 300)} ; écran : ${plat(await bloc.innerText())}`)
      await capturer(page, 'L74-ACAL2178-second-resynchroniser')
      await page.goto(`/ventes/devis/nouveau?edit=${ne.id}`)
      await expect(bloc).toBeVisible(T)
      await aJour('après un second « Resynchroniser »')
    }
    await expect(page.getByTestId('cal-ecarts-devis')).toHaveCount(0)
    await capturer(page, 'L74-ACAL2178-devis-final')
    await ouvrirAtelier(page, c.id)
    await page.getByTestId('cal-etape-electrique').click()
    await expect(page.getByTestId('cal-elec-onduleur').locator('.cel-choix-nom').first()).toHaveText(c.onduleurs.A.nom, T)
    await expect(page.getByTestId('cal-elec-batterie').locator('.cel-choix-nom').first()).toHaveText(c.batteries.B.nom, T)
    expect(ecarts, 'le devis dit « à jour » après la mise à jour').toEqual([])
  } catch (e) { await page.getByTestId('cal-bloc-calepinage-devis').scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {}); await capturer(page, 'L74-ACAL2178-rouge').catch(() => {}); throw e
  } finally { await quitter(page); await nettoyer(c) }
})

etape('L74.2178-ONDULEUR-CALEPINAGE-BATTERIE-DEVIS', ['ACAL2178'], async (o) => {
  // Le croisement inverse, depuis l'étape Documents de l'atelier.
  const { page } = o
  const c = await monter('PAR-ARTICLE-INV', quatorzePanneaux(), { hybride: true })
  try {
    const ne = await deuxEcarts(o, c)
    await page.getByTestId('cal-etape-documents').click()
    await choisirParArticle(page, c, { onduleur: 'calepinage', batterie: 'devis' })
    const apercu = await confirmerApercu(page, c, 'L74-ACAL2178-apercu-inverse', o.suivi)
    expect(apercu, 'l’aperçu nomme l’onduleur gardé').toContain(c.onduleurs.B.nom)
    const fin = await lignesDuDevis(c)
    console.log(`[2178] devis final (inverse) : ${J(fin)}`)
    expect(fin.map((d) => [d.id, d.materiel])).toEqual([[ne.id, ['batterie A (avec) x1', 'onduleur B (avec) x1']]])
    const e = await lireEntree(page.request, c.id)
    expect([e.onduleur_produit, e.batterie?.produit]).toEqual([c.onduleurs.B.id, c.batteries.A.id])
    // Après la mise à jour réussie, l'écran ne repose plus la question. Trois mesures : aussitôt, après « J’ai lu », après rechargement.
    const ecarts = []
    const question = page.getByTestId('cal-ecarts-devis')
    const encorePosee = async (quand) => {
      // Une étape en chargement ne prouve pas une absence : le devis lié est affiché, puis la lecture des écarts a le temps d'arriver.
      await expect(page.getByText(/^\s*Devis lié/).first(), `${quand} : étape Documents chargée`).toBeVisible({ timeout: 240_000 })
      await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {})
      const partie = await question.waitFor({ state: 'detached', timeout: 45_000 }).then(() => true, () => false)
      const servi = await lireJson(await page.request.get(`${CAL}/calepinages/${c.id}/ecarts-devis/`, T), 'ecarts-devis')
      console.log(`[2178] ${quand} : question ${partie ? 'partie' : `encore là « ${plat(await question.innerText()).slice(0, 260)} »`} ; serveur : ${servi.ecarts?.length ?? 0} écart(s)`)
      if (!partie) ecarts.push(`${quand} : question encore posée (serveur : ${servi.ecarts?.length ?? 0} écart)`)
    }
    await encorePosee('après la mise à jour')
    if (ecarts.length) { await question.scrollIntoViewIfNeeded(); await capturer(page, 'L74-ACAL2178-question-restee') }
    const lu = page.getByRole('button', { name: 'J’ai lu' })
    if (await lu.isVisible()) { await lu.click(); await expect(lu).toBeHidden(T); await encorePosee('après « J’ai lu »'); await capturer(page, 'L74-ACAL2178-apres-lu') }
    await ouvrirAtelier(page, c.id)
    await page.getByTestId('cal-etape-documents').click()
    await encorePosee('après rechargement')
    await capturer(page, 'L74-ACAL2178-documents-relus')
    expect(ecarts, 'la question disparaît une fois le devis mis à jour').toEqual([])
  } catch (e) { await capturer(page, 'L74-ACAL2178-rouge-inverse').catch(() => {}); throw e
  } finally { await quitter(page); await nettoyer(c) }
})

// ═════════════════════════════ gestes communs aux parcours 3 et 4 ═════════════════════════════
const lirePret = async (request, id) => lireJson(await request.get(`${CAL}/calepinages/${id}/pret-a-envoyer/`, T), 'pret-a-envoyer')
/** Tous les contrôles servis, où qu'ils soient rangés dans la réponse. */
function controle(corps, code) {
  const vus = []
  const lire = (x) => {
    if (Array.isArray(x)) x.forEach(lire)
    else if (x && typeof x === 'object') { if ((x.code ?? x.cle) === code && x.etat) vus.push(x); Object.values(x).forEach(lire) }
  }
  lire(corps)
  return vus[0] ?? null
}
async function enregistrer(page, id) {
  await expect(boutonEnregistrer(page), '« Enregistrer le calepinage » actif').toBeEnabled({ timeout: 60_000 })
  const ecrit = page.waitForResponse((x) => x.request().method() !== 'GET' && new URL(x.url()).pathname.endsWith(`/calepinages/${id}/layout/`), T)
  await boutonEnregistrer(page).click()
  const r = await ecrit
  expect(r.status(), `Enregistrer → ${(await r.text()).slice(0, 300)}`).toBeLessThan(300)
  await expect(page.getByTestId('cal-barre-projet').getByText(ENREGISTRE), 'l’écran dit « Enregistré à … »').toBeVisible({ timeout: 60_000 })
}
const devisDuLead = (c) => py(`from apps.ventes.models import Devis
sortie(list(Devis.objects.filter(lead_id=${Number(c.lead)}).values_list('reference', flat=True)))`)

// ═════════════════════════════ 3. P102-01 — pans superposés ═════════════════════════════
const M_LNG = 111_320 * Math.cos((33.5732 * Math.PI) / 180)
/** Noms de l'atelier (« Zone 1 », « Zone 2 » : le rang, seul nom qu'il enregistre). Zone 2 : la zone 1 décalée vers l'est de `d` degrés. Rectangles : l'aire commune se calcule à la main. */
const decale = (d) => PAN_A.map(([lng, lat]) => [lng + d, lat])
const deuxPans = (d) => ({ version: 2, pin: PIN, activeAreaId: 'z2', zones: [
  zone('z1', 'Zone 1', PAN_A, { neededPanels: 14, result: { count: 14, kwc: 9.94 } }),
  zone('z2', 'Zone 2', decale(d), { neededPanels: 14, result: { count: 14, kwc: 9.94 } }),
] })
const AIRE = 0.0001 * M_LNG * 0.0002 * 111_320 // moitié du pan A, m²
const nombre = (t) => Number(String(t).replace(/[\s  ]/g, '').replace(',', '.'))

/** Glisse à la souris un sommet du pan ouvert jusqu'à une position de la carte. */
async function glisserSommet(page, de, vers) {
  await expect.poll(() => page.evaluate(() => { const m = window.__carteAtelier(); return !m.isMoving() && !m.isEasing?.() }), T).toBe(true)
  const [a, b] = await page.evaluate((pts) => {
    const m = window.__carteAtelier()
    const r = m.getCanvas().getBoundingClientRect()
    return pts.map((p) => { const q = m.project(p); return { x: r.left + q.x, y: r.top + q.y } })
  }, [de, vers])
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 6 })
  await page.mouse.move(b.x, b.y, { steps: 6 })
  await page.mouse.up()
}

etape('L74.P102-01-SUPERPOSES', ['P102-01'], async ({ page, context, suivi }) => {
  await poserMeteo()
  await carteRefusee(context, suivi)
  suivi.attendre(/\/calepinages\/\d+\/simuler\//, 409)
  const c = await monter('SUPERPOSES', deuxPans(0.0001))
  try {
    await ouvrirAtelier(page, c.id, { expert: true })
    const avis = page.locator('#rp9-superposition')
    await expect(avis, 'la superposition est dite').toBeVisible(T)
    const dit = plat(await avis.innerText())
    console.log(`[P102-01] écran : ${dit} (aire attendue ${AIRE.toFixed(1)} m²)`)
    expect(dit).toMatch(/^Ce pan recouvre le pan « Zone 1 » sur [\d\s,]+ m² : un même endroit du toit ne peut porter qu.un pan\. Corrigez le contour de l.un des deux\.$/)
    expect(Math.abs(nombre(dit.match(/sur ([\d\s,]+) m²/)[1]) / AIRE - 1), 'aire commune juste à 1 %').toBeLessThan(0.01)
    await avis.scrollIntoViewIfNeeded()
    await capturer(page, 'L74-P102-01-atelier')

    const pret = controle(await lirePret(page.request, c.id), 'pans_superposes')
    console.log(`[P102-01] contrôle : ${J(pret)}`)
    expect(pret?.etat, 'point bloquant').toBe('bloquant')
    expect(J(pret)).toMatch(/Zone 2 recouvre le (pan )?Zone 1 sur/)

    await page.getByTestId('cal-etape-documents').click()
    await expect(page.getByText('Pans sans superposition').first(), 'le point est nommé à l’étape Documents').toBeVisible(T)
    await expect(page.getByText(/Zone 2 recouvre le (pan )?Zone 1 sur/).first()).toBeVisible(T)
    await page.getByText('Pans sans superposition').first().scrollIntoViewIfNeeded()
    await capturer(page, 'L74-P102-01-documents')
    await expect(page.getByText(/^Ce(s)? points? bloque(nt)? le devis : à régler avant de le générer\.$/).first(), 'l’écran promet le blocage').toBeVisible(T)
  } finally { await quitter(page); await nettoyer(c) }
})

/** Demande le devis et suit l'écran jusqu'à la réponse finale : pose à simuler (l'écran relance seul), taille à confirmer (un clic). */
async function demanderDevis(page, id) {
  const lire = () => page.waitForResponse(async (r) => {
    if (r.request().method() !== 'POST' || !r.url().includes(`/calepinages/${id}/generer-devis/`)) return false
    return !(r.status() === 409 && (await r.json().catch(() => ({}))).code === 'simulation_en_cours')
  }, { timeout: 300_000 })
  await expect(page.getByTestId('cal-generer-devis')).toBeEnabled({ timeout: 240_000 })
  let finale = lire()
  await page.getByTestId('cal-generer-devis').click()
  let r = await finale
  let corps = await r.json().catch(() => ({}))
  if (r.status() === 409 && corps.code === 'confirmation_taille') {
    console.log(`[P102-01] taille à confirmer : ${corps.detail}`)
    finale = lire()
    await page.getByTestId('cal-devis-confirmation-taille').getByRole('button').first().click()
    r = await finale
    corps = await r.json().catch(() => ({}))
  }
  return { statut: r.status(), corps }
}

etape('L74.P102-01-DEVIS-APPROBATEUR', ['P102-01'], async ({ page, context, suivi }) => {
  // Le Directeur garde le bouton : la superposition doit au moins lui être opposée avant que le devis naisse.
  await poserMeteo()
  await carteRefusee(context, suivi)
  suivi.attendre(/\/calepinages\/\d+\/simuler\//, 409)
  const c = await monter('SUPERPOSES-DIR', deuxPans(0.0001))
  suivi.attendre(new RegExp(`/calepinages/${c.id}/generer-devis/`), 409)
  suivi.attendre(new RegExp(`/calepinages/${c.id}/generer-devis/`), 422)
  try {
    await attendreConception(c.lead)
    await ouvrirAtelier(page, c.id)
    await page.getByTestId('cal-etape-documents').click()
    await expect(page.getByText(/Zone 2 recouvre le (pan )?Zone 1 sur/).first()).toBeVisible(T)
    const g = await demanderDevis(page, c.id)
    console.log(`[P102-01] approbateur → ${g.statut} ${J(g.corps).slice(0, 900)}`)
    await page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => {})
    await capturer(page, 'L74-P102-01-devis-approbateur')
    const nes = await devisDuLead(c)
    console.log(`[P102-01] devis du lead : ${J(nes)}`)
    expect({ refuse: g.statut >= 400, ditLaSuperposition: /recouvre|superpos/.test(J(g.corps)), devisNes: nes.length }, 'point « bloque le devis » : aucun devis sans que la superposition soit opposée')
      .toEqual({ refuse: true, ditLaSuperposition: true, devisNes: 0 })
  } finally { await quitter(page); await nettoyer(c) }
})

etape('L74.P102-01-DEVIS-NON-APPROBATEUR', ['P102-01'], async ({ page, suivi }) => {
  await poserMeteo()
  const c = await monter('SUPERPOSES-RESP', deuxPans(0.0001))
  const contexte = await page.context().browser().newContext({ baseURL: test.info().project.use.baseURL, storageState: { cookies: [], origins: [] }, viewport: { width: 1440, height: 900 } })
  try {
    await attendreConception(c.lead)
    await connexionApi(contexte.request, { username: SECOND_USER, password: ADMIN.password })
    await carteRefusee(contexte, suivi)
    suivi.attendre(/\/calepinages\/\d+\/simuler\//, 409)
    const resp = await contexte.newPage()
    suivi.surveiller(resp)
    await resp.goto(`/calepinage/${c.id}`)
    await expect(resp.locator('#rp9-superposition'), 'la superposition est dite à ce compte aussi').toBeVisible({ timeout: 240_000 })
    await fermerMomentAccueil(resp)
    await resp.getByTestId('cal-etape-documents').click()
    const bloque = resp.getByTestId('cal-devis-bloque-avant')
    await expect(bloque, 'bloqué, dit avant l’envoi').toBeVisible(T)
    console.log(`[P102-01] non-approbateur : ${plat(await bloque.innerText())}`)
    await expect(bloque).toContainText('Pans sans superposition')
    await expect(resp.getByTestId('cal-generer-devis').first()).toBeDisabled()
    await capturer(resp, 'L74-P102-01-devis-non-approbateur')
    // Le même compte, en direct sur l'API : l'écran ne doit pas être la seule garde.
    let r
    await expect.poll(async () => {
      r = await contexte.request.post(`${CAL}/calepinages/${c.id}/generer-devis/`, { timeout: 240_000, data: { confirmer_taille: true }, headers: { 'Idempotency-Key': `cloud8-F-${c.marque}-${Date.now()}` } })
      return (await r.json().catch(() => ({}))).code === 'simulation_en_cours'
    }, { timeout: 300_000, intervals: [5000] }).toBe(false)
    const corps = await r.text()
    const nes = await devisDuLead(c)
    console.log(`[P102-01] API directe, non-approbateur → ${r.status()} ${corps.slice(0, 700)} ; devis du lead : ${J(nes)}`)
    expect({ refuse: r.status() >= 400, ditLaSuperposition: /recouvre|superpos/.test(corps), devisNes: nes.length }, 'le serveur refuse lui aussi')
      .toEqual({ refuse: true, ditLaSuperposition: true, devisNes: 0 })
    await quitter(resp)
  } finally { await contexte.close(); await nettoyer(c) }
})

etape('L74.P102-01-CORRIGE', ['P102-01'], async ({ page, context, suivi }) => {
  await poserMeteo()
  await carteRefusee(context, suivi)
  suivi.attendre(/\/calepinages\/\d+\/simuler\//, 409)
  const c = await monter('CORRIGE', deuxPans(0.0001))
  try {
    await ouvrirAtelier(page, c.id, { expert: true })
    const avis = page.locator('#rp9-superposition')
    await expect(avis).toBeVisible(T)
    await page.getByTestId('cal-etape-toit').click()
    const avant = nombre((await avis.innerText()).match(/sur ([\d\s,  ]+) m²/)[1])
    // Le bord ouest du pan B, sommet par sommet, repoussé à l'est du pan A.
    const est = -7.5897 + 0.00002
    await glisserSommet(page, [-7.5898, 33.5732], [est, 33.5732])
    await expect.poll(async () => nombre((await avis.innerText()).match(/sur ([\d\s,  ]+) m²/)[1]), { ...T, message: 'l’aire dite suit le tracé' }).toBeLessThan(avant * 0.6)
    console.log(`[P102-01] après un sommet : ${plat(await avis.innerText())} (avant ${avant} m²)`)
    await glisserSommet(page, [-7.5898, 33.5730], [est, 33.5730])
    await expect(avis, 'plus de superposition : l’avis disparaît').toHaveCount(0, T)
    await capturer(page, 'L74-P102-01-corrige')
    await enregistrer(page, c.id)
    const pret = controle(await lirePret(page.request, c.id), 'pans_superposes')
    console.log(`[P102-01] contrôle après correction : ${J(pret)}`)
    expect(pret?.etat).toBe('ok')
    await ouvrirAtelier(page, c.id, { expert: true })
    await expect(avis, 'relu après rechargement').toHaveCount(0)
  } finally { await quitter(page); await nettoyer(c) }
})

etape('L74.P102-01-COTE-A-COTE', ['P102-01'], async ({ page, context, suivi }) => {
  // Deux pans qui se TOUCHENT (arête commune, faîtage) : rien n'est dit, rien n'est bloqué.
  await carteRefusee(context, suivi)
  suivi.attendre(/\/calepinages\/\d+\/simuler\//, 409)
  const c = await monter('COTE', deuxPans(0.0002))
  try {
    await ouvrirAtelier(page, c.id, { expert: true })
    await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {})
    await expect(page.locator('#rp9-superposition')).toHaveCount(0)
    expect(controle(await lirePret(page.request, c.id), 'pans_superposes')?.etat).toBe('ok')
  } finally { await quitter(page); await nettoyer(c) }
})

// ═════════════════════════════ 4. R104-9 — Résultats, pose non enregistrée ═════════════════════════════
const resultat = async (request, id) => lireJson(await request.get(`${CAL}/calepinages/${id}/resultat/`, T), 'resultat')
async function simuler(request, id) {
  let r
  await expect.poll(async () => { r = await request.post(`${CAL}/calepinages/${id}/simuler/`, { ...T, data: { forcer: true } }); return r.status() }, { timeout: 180_000, intervals: [3000] }).toBe(202)
  const { job_id: job } = await r.json()
  let vu
  await expect.poll(async () => { vu = await lireJson(await request.get(`${CAL}/moteur/resultat/${job}/`, T), 'job'); return ['done', 'failed'].includes(vu.statut) }, { timeout: 300_000, intervals: [2000] }).toBe(true)
  expect(vu.statut, J(vu).slice(0, 500)).toBe('done')
  return resultat(request, id)
}
const BANDEAU = '[data-zone="pose-ecran-differente"]'

const jouerPose = (suite) => async ({ page, context, suivi }) => {
  await poserMeteo()
  await carteRefusee(context, suivi)
  suivi.attendre(/\/calepinages\/\d+\/simuler\//, 409)
  const c = await monter('POSE', quatorzePanneaux())
  try {
    await ouvrirAtelier(page, c.id)
    await page.getByTestId('cal-etape-panneaux').click()
    const facture = page.getByTestId('cal-panneaux-option-facture')
    // Le panneau se choisit dans la liste : le « module de départ » du catalogue partagé peut être le produit d'une autre voie.
    await expect(page.locator('#cal-pan-module')).toBeEnabled(T)
    await page.locator('#cal-pan-module').click()
    await page.getByRole('listbox', { name: 'Modèles de panneaux' }).getByRole('button').filter({ hasText: /Canadian Solar.*710|CS.*710/ }).first().click()
    await expect(page.locator('#cal-pan-module')).toContainText(/Canadian Solar/, T)
    await expect(facture).toContainText(/panneaux/, { timeout: 240_000 })
    await facture.click()
    await enregistrer(page, c.id)
    const n = (await simuler(page.request, c.id)).pose.total_modules
    expect(n).toBeGreaterThan(3)
    // Pose enregistrée ET simulée : aucun bandeau.
    await ouvrirAtelier(page, c.id)
    await page.getByTestId('cal-etape-resultats').click()
    const heros = page.locator('[data-tuile="heros"]').first()
    await expect(heros).toContainText(/kWh/, { timeout: 240_000 })
    await expect(page.locator(BANDEAU), 'pose enregistrée : aucun bandeau').toHaveCount(0)
    const avant = plat(await heros.innerText())
    // Deux panneaux retirés, sans enregistrer.
    await page.getByTestId('cal-etape-panneaux').click()
    // En Guidé, « Retirer un panneau » est rangé sous « Personnaliser la disposition » (replié à l'ouverture).
    const retirer = page.getByTestId('cal-panneaux-retirer-un')
    await page.getByTestId('cal-panneaux-disposition').locator('summary').click()
    await expect(retirer).toBeVisible(T)
    await retirer.scrollIntoViewIfNeeded()
    const pose = async () => Number(plat(await page.getByTestId('cal-barre-projet').innerText()).match(/(\d+) panneaux/)[1])
    expect(await pose(), 'pose relue = pose enregistrée').toBe(n)
    for (const voulu of [n - 1, n - 2]) {
      await expect.poll(async () => (await retirer.isEnabled()) || (await page.locator('[data-zone="retrait-impossible"]').allInnerTexts()).join(' '), { timeout: 120_000 }).toBe(true)
      await retirer.click()
      await expect.poll(pose, T).toBe(voulu)
    }
    await expect(page.getByTestId('cal-barre-projet').getByText('Modifications non enregistrées')).toBeVisible(T)
    await page.getByTestId('cal-etape-resultats').click()
    const bandeau = page.locator(BANDEAU)
    await expect(bandeau).toBeVisible(T)
    const dit = plat(await bandeau.innerText())
    console.log(`[R104-9] enregistrés ${n} ; bandeau : ${dit} ; heros avant « ${avant} », après « ${plat(await heros.innerText())} »`)
    expect(dit).toContain(`Les chiffres de cette étape sont ceux de la pose enregistrée de ${n} panneaux ; la pose à l’écran en compte ${n - 2}, pas encore enregistrés.`)
    expect(dit).toContain('Enregistrez la pose, puis relancez la simulation pour voir ses résultats.')
    await expect(heros, 'le chiffre servi dit de quelle pose il vient').toContainText(/pose enregistrée/i)
    await bandeau.scrollIntoViewIfNeeded()
    await capturer(page, 'L74-R104-9-bandeau')
    // Enregistrée : le bandeau s'en va, et la pose servie compte ce que l'écran comptait.
    await enregistrer(page, c.id)
    await expect(bandeau, 'pose enregistrée : le bandeau disparaît').toHaveCount(0, T)
    await expect.poll(async () => (await resultat(page.request, c.id)).pose.total_modules, T).toBe(n - 2)
    await capturer(page, 'L74-R104-9-enregistree')
    if (suite) await suite({ page, c, heros })
  } catch (e) { await capturer(page, 'L74-R104-9-rouge').catch(() => {}); throw e
  } finally { await quitter(page); await nettoyer(c) }
}
etape('L74.R104-9-POSE-NON-ENREGISTREE', ['R104-9'], jouerPose())
/** La suite du même geste : la pose enregistrée est resimulée d'elle-même, et l'étape restée ouverte doit montrer le chiffre que
    le serveur sert (jamais celui de l'ancienne pose sous une barre qui dit « Simulation à jour »). */
etape('L74.R104-9-APRES-ENREGISTREMENT', ['R104-9'], jouerPose(async ({ page, c, heros }) => {
  let servi
  await expect.poll(async () => { servi = await resultat(page.request, c.id); return servi.simule === true && servi.simulation_perimee !== true && typeof servi.production?.total?.p50_kwh === 'number' }, { timeout: 300_000, intervals: [3000], message: 'la pose enregistrée est resimulée' }).toBe(true)
  const attendu = String(Math.round(servi.production.total.p50_kwh))
  const lu = async () => plat(await heros.innerText())
  const chiffre = (t) => (t.match(/([\d\s]+)kWh/)?.[1] ?? '').replace(/\s/g, '')
  const barre = async () => plat(await page.getByTestId('cal-barre-projet').innerText()).slice(0, 200)
  const ecarts = []
  const juger = async (quand) => {
    const ok = await expect.poll(async () => chiffre(await lu()), { timeout: 60_000 }).toBe(attendu).then(() => true, () => false)
    const dit = `${quand} : écran « ${await lu()} » ; serveur ${attendu} kWh pour ${servi.pose.total_modules} panneaux ; barre « ${await barre()} »`
    console.log(`[R104-9] ${dit}`)
    if (!ok) ecarts.push(dit)
  }
  await juger('étape restée ouverte')
  await capturer(page, 'L74-R104-9-apres-enregistrement')
  await page.getByTestId('cal-etape-panneaux').click()
  await page.getByTestId('cal-etape-resultats').click()
  await expect(heros).toContainText(/kWh/, T)
  await juger('après un aller-retour par Panneaux')
  expect(ecarts, 'l’étape Résultats montre le chiffre servi pour la pose enregistrée').toEqual([])
}))

// ═════════════════════════════ 5. P102-12 — un devis signé garde l'ancien dessin du schéma ═════════════════════════════
/** Le moteur de dessin d'AVANT P102-12, lu dans l'historique : la référence ne vient pas du code jugé. */
const AVANT_P102_12 = '268a1a1cbc'
const moteurAvant = () => execFileSync('git', ['show', `${AVANT_P102_12}:backend/django_core/core/electrique/schema.py`], { cwd: RACINE, encoding: 'utf8' })
const devisAuSchema = (onduleur, batterie) => py(`import uuid
from apps.crm.models import Client
from apps.stock.models import Produit
from apps.ventes.models import Devis, LigneDevis, ShareLink
from apps.ventes.electrical_service import build_electrical_design
co = U.objects.get(username='demo_admin').company
cl = Client.objects.create(company=co, nom='cloud8-F schema')
d = Devis.objects.create(company=co, reference='C8F-' + uuid.uuid4().hex[:8].upper(), client=cl, statut='envoye',
    roof_layout={'_pans_geometry': [{'label': 'Sud', 'nb_panneaux': 14, 'azimut_deg': 180, 'inclinaison_deg': 20}]})
for nom, q in ((${J(CATALOGUE.module)}, 14), (${J(onduleur)}, 1), (${J(batterie ?? '')}, 1)):
    if nom:
        p = Produit.objects.get(company=co, nom=nom, is_archived=False)
        LigneDevis.objects.create(devis=d, produit=p, designation=nom, quantite=q, prix_unitaire=p.prix_vente)
build_electrical_design(d)
jeton = str(uuid.uuid4())
ShareLink.objects.create(company=co, devis=d, token=jeton, niveau=ShareLink.NIVEAU_CONFIANCE)
sortie({'id': d.pk, 'client': cl.pk, 'jeton': jeton})`)
/** Le dessin de référence d'un devis : même étude, même cartouche, moteur d'avant. */
const dessinAvant = (d) => py(`import sys, types
from unittest import mock as mk
from apps.ventes.models import Devis
from apps.ventes.public_views import _safe_sld_svg
m = types.ModuleType('core.electrique.schema_avant')
m.__package__ = 'core.electrique'
sys.modules[m.__name__] = m
exec(compile(json.loads(${j(moteurAvant())}), 'schema_avant', 'exec'), m.__dict__)
with mk.patch('core.electrique.schema.rendre_schema', lambda *a, textes_entiers=True, **k: m.rendre_schema(*a, **k)):
    sortie(_safe_sld_svg(Devis.objects.get(pk=${Number(d.id)}), standard=False))`)
/** Signature électronique à un instant relatif à la mise en service du nouveau dessin (minutes). */
const signer = (d, minutes) => py(`from datetime import timedelta
from apps.ventes.models import Devis, DevisSignature
from apps.ventes.selectors_deploiement import instant_schema_textes_entiers
quand = instant_schema_textes_entiers() + timedelta(minutes=${Number(minutes)})
d = Devis.objects.get(pk=${Number(d.id)})
s = DevisSignature.objects.filter(devis=d).first() or DevisSignature.objects.create(company=d.company, devis=d, signataire_nom='cloud8-F', consentement_explicite=True, signed_at=quand)
DevisSignature.objects.filter(pk=s.pk).update(signed_at=quand)
Devis.objects.filter(pk=d.pk).update(statut='accepte', date_acceptation=quand.date())
sortie(quand.isoformat())`)
const nettoyerSchema = (d) => d && py(`from apps.crm.models import Client
from apps.ventes.models import Devis
Devis.objects.filter(pk=${Number(d.id)}).delete()
Client.objects.filter(pk=${Number(d.client)}).delete()
sortie(1)`)
const coupes = (svg) => [...svg.matchAll(/>([^<]*…[^<]*)</g)].map((x) => x[1])

for (const [variante, onduleur, batterie] of [['RESEAU', CATALOGUE.reseau.A, null], ['HYBRIDE', CATALOGUE.hybride.A, CATALOGUE.batteries.A]]) {
  etape(`L74.P102-12-SIGNE-${variante}`, ['P102-12'], async ({ page }) => {
    const d = await devisAuSchema(onduleur, batterie)
    const lire = async () => {
      const corps = await lireJson(await page.request.get(`${API_DJANGO}/public/proposal/${d.jeton}/data/`, T), 'proposition publique')
      expect(corps.sld_svg, 'schéma servi au client').toContain('<svg')
      return corps
    }
    const montrer = async (svg, nom) => { await page.setContent(`<body style="margin:0;background:#fff">${svg}</body>`); await capturer(page, nom) }
    try {
      const reference = await dessinAvant(d)
      expect(coupes(reference).length, 'le dessin d’avant abrégeait des textes').toBeGreaterThan(0)
      const envoye = await lire()
      expect(coupes(envoye.sld_svg), 'envoyé, pas signé : textes entiers').toEqual([])
      expect(envoye.sld_svg).not.toBe(reference)
      const t1 = await signer(d, -60)
      const signe = (await lire()).sld_svg
      console.log(`[P102-12] ${variante} : ${coupes(reference).length} textes coupés avant ; signé le ${t1} : ${signe.length} octets, identique au dessin d’avant : ${signe === reference} ; schema_electrique servi : ${envoye.schema_electrique != null}`)
      expect(signe === reference, 'signé AVANT : le dessin signé, à l’octet').toBe(true)
      const t2 = await signer(d, 5)
      const apres = (await lire()).sld_svg
      console.log(`[P102-12] ${variante} : signé le ${t2} : identique au dessin du jour : ${apres === envoye.sld_svg}`)
      expect(apres === envoye.sld_svg, 'signé APRÈS : le dessin du jour, celui qu’il a lu').toBe(true)
      await montrer(envoye.sld_svg, `L74-P102-12-${variante}-du-jour`)
      await montrer(signe, `L74-P102-12-${variante}-signe-avant`)
    } finally { await quitter(page); await nettoyerSchema(d) }
  })
}
