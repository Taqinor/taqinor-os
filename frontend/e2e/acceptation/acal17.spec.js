// Acceptation en direct — groupe ACAL, lot 17 (cloud8-G) : ACAL2164, ACAL2165, ACAL1641, ACAL2052, ACAL2035.
// Gestes réels (souris, doigt, clavier). La carte est montée par le patron ACAL377 (clé factice servie par
// `design-context`, MapTiler refusé 403, déclaré). `builderApi` ne sert qu'à LIRE le document vivant.
// Données propres à chaque étape, préfixées « cloud8-G ».
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, expect } from '@playwright/test'
import { groupe } from './_oracles.js'
import { py, fermerDjangoApresTout } from './_django.js'
import { RACINE } from './_enregistrement.js'
import { API_DJANGO, assurerSessionPage, lireJson, sondeCarte, textePdf } from '../helpers.js'
import { poserBanc } from '../calepinage-maquettes.banc.js'
import { ecranStable, rendu, stable } from './_etats.js'

const etape = groupe('ACAL', ['ACAL2164', 'ACAL2165', 'ACAL1641', 'ACAL2052', 'ACAL2035'])
fermerDjangoApresTout()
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
  await page.screenshot({ path: join(dossier, `${nom}.png`) })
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
lead = Lead.objects.create(company=co, nom='cloud8-G ${tag} ${m}', ville='Casablanca', type_installation='residentiel', **kw)
lay = json.loads(${J(J(layout))})
c = Calepinage.objects.create(company=co, lead_id=lead.pk, titre='cloud8-G ${tag} ${m}', roof_layout=lay, layout_hash=layout_hash(lay))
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
etape('C7.2164-LISTE', ['ACAL2164'], async ({ page }) => {
  const cal = await calepinageAvec('LISTE', unPan())
  const ecarts = []
  try {
    for (const [nomTaille, taille] of [['bureau', BUREAU], ['telephone', TEL]]) {
      for (const t of ['light', 'dark']) {
        await page.setViewportSize(taille)
        await theme(page, t)
        await page.goto('/calepinage')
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
etape('C7.2164-RELEVE', ['ACAL2164'], async ({ page }) => {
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
        await rendu(page) // transition du style de focus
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
etape('C7.2164-TRACE-BUREAU', ['ACAL2164'], (o) => trace(o, BUREAU))
etape('C7.2164-TRACE-TEL', ['ACAL2164'], (o) => trace(o, TEL))

// Point 4 — onglet Fixation : la « Règle appliquée » de chaque ligne se lit.
etape('C7.2164-FIXATION', ['ACAL2164'], async ({ page, context, suivi }) => {
  await carteRefusee(context, suivi)
  simulationAutoAttendue(suivi)
  const cal = await calepinageAvec('FIXATION', unPan())
  const sys = await py(`from apps.calepinage.models import SystemeFixation as S, ComposantFixation as C
co = U.objects.get(username='demo_admin').company
S.objects.filter(company=co, code='cloud8-g-sys').delete()
s = S.objects.create(company=co, code='cloud8-g-sys', libelle='cloud8-G système de preuve', provenance='cloud8-G : saisie de preuve')
C.objects.create(company=co, systeme=s, role='rail', libelle='cloud8-G rail', unite='m', regle={'base': 'longueur_rangees_m', 'facteur': 2}, source='cloud8-G', ordre=1)
C.objects.create(company=co, systeme=s, role='crochet', libelle='cloud8-G crochet', unite='u', regle={'base': 'modules', 'facteur': 4}, source='cloud8-G', ordre=2)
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
  await stable(async () => [await poses(page), await page.locator('#rp9-need-note').innerText()], { pas: 750 })
}

etape('C7.2164-ACCORDS', ['ACAL2164'], async ({ page: initiale, context, suivi }) => {
  let page = initiale
  await carteRefusee(context, suivi)
  simulationAutoAttendue(suivi)
  const cals = []
  const ecarts = []
  try {
    let cal = null
    for (const [l, h] of [[3.2, 2.4], [3.6, 2.8], [4.2, 3.2], [3, 3.6]]) {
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
p = P.objects.filter(company=co, nom='cloud8-G Module 720').first()
if not p:
    p = P.objects.create(company=co, nom='cloud8-G Module 720', sku='CLOUD8G-720', prix_vente=D('1500'), prix_achat=D('999'), quantite_stock=50)
    F.objects.create(company=co, produit=p, type_fiche='module', pmax_wc=D('720'), vmp_v=D('41.5'), voc_v=D('49.6'), isc_a=D('18.4'), imp_a=D('17.4'), temp_coeff_voc_pct_c=D('-0.27'), temp_coeff_pmax_pct_c=D('-0.35'), longueur_mm=2384, largeur_mm=1303)
sortie(p.pk)`)

/** « Module du pan » (Expert) : le module de 720 W de la preuve. */
async function choisir720(page) {
  const liste = page.locator('#rp9-pan-module-select')
  await liste.scrollIntoViewIfNeeded()
  const valeur = await liste.locator('option', { hasText: 'cloud8-G Module 720' }).first().getAttribute('value')
  await liste.selectOption(valeur)
  await images(page, 60)
}

etape('C7.2164-KWC', ['ACAL2164'], async ({ page: initiale, context, suivi }) => {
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
          await stable(() => page.getByTestId('cal-allees-suggestion').first().textContent({ timeout: 3_000 }).catch(() => 'absente'), { pas: 2500 })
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
    await py(`from django.apps import apps
P = apps.get_model('stock', 'Produit')
try:
    P.objects.filter(nom='cloud8-G Module 720').delete()
except Exception as e:
    print(str(e)[:200])
sortie(1)`)
  }
})

// ═════════════════════════════ ACAL1641 (+ ACAL2165 point 1) ═════════════════════════════
const CHAINE_N = /^\s*Chaîne \d+/
const NON_RACCORDE = /^\s*Non raccordé/
for (const passage of [1, 2]) {
  etape(`C7.1641-passage${passage}`, ['ACAL1641', 'ACAL2165'], async ({ page, context, suivi }) => {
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
  // libellesAffectation.ts, lot 22). Comme un installateur, on ENREGISTRE le calepinage quand
  // l'atelier l'offre (pose modifiée à l'ouverture) : la pose stockée est celle rendue, l'affectation servie la suit.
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
  if (aEnregistrer) await enregistrer.click()
  await expect(barre.locator('[data-testid="cal-etat-enregistrement"].cal-etat-ok')).toBeVisible({ timeout: 120_000 })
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

etape('C7.2165-OBSTACLES', ['ACAL2165'], async ({ page: initiale, context, suivi }) => {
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

etape('C7.2165-ESTOUEST', ['ACAL2165'], async ({ page: initiale, context, suivi }) => {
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
    await stable(() => poses(page))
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

etape('C7.2165-MONTRER', ['ACAL2165'], async ({ page, context, suivi, testInfo }) => {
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
    await ecranStable(p, 2000)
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
const ecrire = (nom, texte) => writeFileSync(join(RACINE, 'docs/audits/acceptation/ACAL/captures', nom), texte)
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

// ═════════════════════════════ ACAL2052 ═════════════════════════════
etape('C7.2052', ['ACAL2052'], async ({ page, context, suivi }) => {
  test.setTimeout(1_200_000)
  await carteRefusee(context, suivi)
  simulationAutoAttendue(suivi)
  const b = await banc(page)
  const leads = [b.leadId]
  const ecarts = []
  const noter = (ok, m) => { console.log(`[2052] ${ok ? 'ok' : 'ÉCART'} ${m}`); if (!ok) ecarts.push(m) }
  const designer = async (motif) => {
    await ouvrirSimple(page, b.calId, '?mode=expert')
    await versEtape(page, 'electrique')
    const liste = page.locator('#cel-onduleur-choix')
    await expect(liste).toBeEnabled(T)
    let cible
    await expect.poll(() => liste.locator('option').count(), T).toBeGreaterThan(1)
    console.log(`[2052] liste « Onduleur » : ${J((await liste.locator('option').allTextContents()).filter((t) => !/cloud/i.test(t)))}`)
    await expect.poll(async () => {
      cible = (await liste.locator('option').evaluateAll((o) => o.map((x) => ({ v: x.value, t: x.textContent })))).find((o) => motif.test(o.t) && !/cloud/i.test(o.t))
      return !!cible
    }, T).toBe(true)
    await liste.selectOption(cible.v)
    await expect(page.getByText('Onduleur enregistré').first()).toBeVisible(T)
    console.log(`[2052] désigné sur l'original : ${J(cible)}`)
    await capturer(page, `ACAL2052-original-${/80/.test(cible.t) ? 'inadapte' : 'convient'}`)
    return cible
  }
  const avance = async (id) => {
    await ouvrirSimple(page, id, '?mode=expert')
    const bouton = page.getByTestId('cal-fiche-dupliquer')
    if (!(await bouton.isVisible())) await page.getByRole('button', { name: 'Avancé' }).first().click()
    await expect(bouton).toBeVisible(T)
  }
  const modele = async (id) => {
    await avance(id)
    const m = page.getByTestId('cal-fiche-modele')
    await expect(m).toHaveText('Marquer comme modèle', T)
    await m.click()
    await expect(m).toHaveText('Retirer des modèles', T)
  }
  const dupliquer = async (autreLead) => {
    await avance(b.calId)
    await page.getByTestId('cal-fiche-dupliquer').click()
    await expect(page.getByTestId('cal-fiche-dupliquer-confirmation')).toBeVisible()
    if (autreLead) {
      const champ = page.getByTestId('cal-fiche-dupliquer-lead').locator('input, [role="combobox"], button').first()
      await champ.click()
      await page.keyboard.type(autreLead.nom)
      await page.getByRole('option', { name: new RegExp(autreLead.nom) }).first().click()
    }
    const reponse = page.waitForResponse((r) => r.request().method() === 'POST' && /\/dupliquer\/$/.test(r.url()), { timeout: 60_000 })
    await page.getByTestId('cal-fiche-dupliquer-confirmer').click()
    const r = await reponse
    const corps = await r.json().catch(() => ({}))
    expect(r.status(), `dupliquer → ${J(corps).slice(0, 400)}`).toBeLessThan(300)
    console.log(`[2052] copie ${corps.calepinage} (${corps.nom})`)
    // laisser l'écran finir ce qui suit la duplication avant de naviguer ailleurs
    await page.waitForURL(new RegExp(`/calepinage/${corps.calepinage}(\\D|$)`), T) // l'écran ouvre la copie
    await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {})
    // la copie est chargée avant la première image : une capture prise pendant la navigation ne revient pas
    await expect(page.getByTestId('cal-barre-projet')).toBeVisible({ timeout: 240_000 })
    await expect(page.locator('#rp9-status')).not.toHaveText(/^Chargement/, { timeout: 240_000 })
    await ecranStable(page, 2000)
    return corps.calepinage
  }
  const nouveauLead = async (tag) => {
    const nom = `cloud8-G ${tag} ${marque()}`
    const id = (await py(`from apps.crm.models import Lead
o = Lead.objects.get(pk=${Number(b.leadId)})
l = Lead.objects.create(company=o.company, nom=${JSON.stringify(nom)}, ville=o.ville, gps_lat=o.gps_lat, gps_lng=o.gps_lng, facture_hiver=o.facture_hiver, facture_ete=o.facture_ete, ete_differente=o.ete_differente, raccordement=o.raccordement)
sortie({'id': l.pk})`)).id
    leads.push(id)
    return { id, nom }
  }
  const nomOnduleur = (t) => (t.match(/Onduleur[^·(—]*?\d+\s?kW[^·(—]*?(Monophasé|Triphasé)/i) || [t])[0].trim()
  const jugerCopie = async (id, cas, choisi, convient, lead) => {
    await conceptionPrete(lead).catch(() => console.log(`[2052] ${cas} : aucune conception courante pour le lead ${lead}`))
    const lire = async () => {
      await ouvrirSimple(page, id, '?mode=expert')
      await versEtape(page, 'documents')
      const bloc = page.locator('[data-zone="apercu-materiel-devis"]').first()
      await expect(bloc).toContainText(/Onduleur/i, T)
      await stable(() => bloc.innerText(), { pas: 2000 }) // le bloc se redessine à l'arrivée de l'aperçu
      await expect(async () => { await bloc.scrollIntoViewIfNeeded({ timeout: 5000 }) }).toPass({ timeout: 60_000 })
      const api = await lireApi(page, `calepinages/${id}/apercu-devis/`)
      const res = await lireApi(page, `calepinages/${id}/resultat/`)
      const stocke = await py(`from apps.calepinage.models import Calepinage
sortie({k: v for k, v in (Calepinage.objects.get(pk=${Number(id)}).resultat or {}).items() if k.startswith('onduleur')})`)
      return { stocke, bloc: bloc, ecran: plat(await bloc.innerText()), api: { onduleurs: (api.options || []).map((o) => o.onduleur?.designation ?? o.onduleur), ecarts: (api.ecarts || []).map((e) => e.message) }, marqueur: res.onduleur_repris ?? null }
    }
    const un = await lire()
    console.log(`[2052] ${cas} écran : ${un.ecran}`)
    console.log(`[2052] ${cas} api : ${J(un.api)} · marqueur ${J(un.marqueur)} · stocké ${J(un.stocke)}`)
    await capturer(page, `ACAL2052-${cas}`)
    // la phrase du devis est sous la ligne de flottaison : on fait défiler comme le ferait la personne,
    // puis on vérifie que rien ne la recouvre et on capture l'écran tel quel
    await un.bloc.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await stable(() => un.bloc.evaluate((el) => Math.round(el.getBoundingClientRect().top)), { pas: 400 })
    const lisible = await un.bloc.evaluate((el) => {
      const r = el.getBoundingClientRect()
      const vus = [0.15, 0.5, 0.85].map((f) => el.contains(el.ownerDocument.elementFromPoint(r.left + 20, r.top + r.height * f)))
      return { haut: Math.round(r.top), bas: Math.round(r.bottom), vus }
    })
    console.log(`[2052] ${cas} lisible après défilement : ${J(lisible)}`)
    noter(lisible.vus.every(Boolean), `${cas} : l'aperçu du devis se lit à l'écran après défilement`)
    await page.screenshot({ path: `../docs/audits/acceptation/ACAL/captures/ACAL2052-${cas}-apercu.png` })
    const court = nomOnduleur(choisi.t)
    const refus = (t) => (t.match(/L’onduleur « [^»]+ » de l’original n’est pas repris : .*?Le devis prend « [^»]+ »\./) || [null])[0]
    if (convient) noter(un.api.onduleurs.every((o) => o === court) && !refus(un.ecran), `${cas} : l'aperçu porte « ${court} »`)
    else noter(!!refus(un.ecran) && refus(un.ecran).includes(court), `${cas} : la raison du refus est écrite dans l'aperçu`)
    const deux = await lire()
    if (deux.ecran !== un.ecran) console.log(`[2052] ${cas} relecture différente : ${deux.ecran}`)
    noter(refus(deux.ecran) === refus(un.ecran) && J(deux.api.onduleurs) === J(un.api.onduleurs) && J(deux.stocke) === J(un.stocke), `${cas} : onduleur et raison relus identiques après rechargement`)
    return un
  }
  try {
    // 9 panneaux (6,39 kWc) : un 5 kW y convient (rapport 1,28) ; à 10 (1,42) et 12 il est refusé par la règle du devis.
    await etapePanneaux(page, b.calId)
    await saisirBesoin(page, 9)
    await enregistrer(page)
    console.log(`[2052] pose de l'original portée à ${await poses(page)} panneaux`)
    const bon = await designer(/réseau Huawei 5kW Monophasé/i) // convient à 9 panneaux
    await modele(b.calId)
    const c1 = await dupliquer(null)
    await jugerCopie(c1, 'convient-meme-lead', bon, true, b.leadId)
    // le devis de la copie porte cet onduleur
    await ouvrirSimple(page, c1, '?mode=expert')
    const devis = await genererDevis(page, c1, b.leadId, suivi)
    const lignes = (await py(`from apps.ventes.models import Devis
sortie([l.designation for l in Devis.objects.get(pk=${Number(devis)}).lignes.all()])`))
    console.log(`[2052] devis ${devis} lignes ${J(lignes)}`)
    noter(lignes.some((l) => plat(l).includes(nomOnduleur(bon.t))), `devis de la copie : ligne « ${nomOnduleur(bon.t)} »`)
    await capturer(page, 'ACAL2052-devis-copie')
    const autre = await nouveauLead('COPIE-A')
    await jugerCopie(await dupliquer(autre), 'convient-autre-lead', bon, true, autre.id)
    const gros = await designer(/80\s?kW/i)
    const autre2 = await nouveauLead('COPIE-B')
    await jugerCopie(await dupliquer(autre2), 'inadapte-autre-lead', gros, false, autre2.id)
    await modele(c1)
    await jugerCopie(await dupliquer(null), 'inadapte-meme-lead', gros, false, b.leadId)
    expect(ecarts).toEqual([])
  } finally {
    await nettoyer(page, ...leads.map((lead) => ({ lead })))
  }
})

// ═════════════════════════════ ACAL2035 ═════════════════════════════
etape('C7.2035', ['ACAL2035'], async ({ page, context, suivi }) => {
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
      ecrire(`${nom}.pdf.tmp`, octets)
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
    await ecranStable(page, 2000)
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
