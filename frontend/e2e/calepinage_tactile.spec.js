// CAL107 — l'atelier de calepinage (roofPro11, `#rp9-map`) doit être réellement
// utilisable au DOIGT sur tablette : tracer un toit, poser un obstacle, déplacer
// un panneau — les mêmes gestes que la souris, jamais un repli dégradé. Ce spec
// force un viewport tactile (tablette, `hasTouch: true`) et rejoue le parcours
// avec des taps/glissés tactiles plutôt que des clics souris.
//
// Parité geste souris ↔ tactile assurée par le dispatcher de `roof-tool-pro11.ts`
// (mousedown/mousemove/mouseup ↔ touchstart/touchmove/touchend, mêmes fonctions
// `beginDraw/moveDraw/endDraw`, `tryBeginMove/doMove/endMove`) + le filet de
// sécurité CAL107 (un glissé relâché hors du canvas termine quand même le geste,
// parité avec le PV34 de `layoutEditor.ts`) + la boîte de tolérance ajoutée à
// `obstacleAtPoint` (doigt ⊃ trait fin).
import { expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { testSessionFraiche as test, gotoLeads, createLead, uniq, API_DJANGO, lireJson, telephoneMobileUnique, sondeCarte, repondreEnModifiant } from './helpers'

test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true })

/** Le lead vient d'être créé par `createLead` (nom connu, pas d'id) : on retrouve
 *  son id via l'API (recherche par nom, `search_fields` inclut `nom` — apps/crm/
 *  views.py `LeadViewSet.search_fields`) pour naviguer directement sur
 *  `/devis-design/:id` (le builder 3D en mode lead), sans dépendre d'un lien UI
 *  qui pourrait changer d'écran d'origine. */
async function leadIdByName(page, name) {
  const res = await page.request.get(`/api/django/crm/leads/?search=${encodeURIComponent(name)}&page_size=1`)
  expect(res.ok(), `GET /crm/leads/?search= (${res.status()})`).toBeTruthy()
  const body = await res.json()
  const rows = Array.isArray(body) ? body : body.results
  expect(rows?.length, `lead "${name}" introuvable via l'API`).toBeGreaterThan(0)
  return rows[0].id
}

// ACAL1346 — rejoué en portrait (820 × 1180) ET en paysage (1180 × 820), la taille du constat.
for (const viewport of [{ width: 820, height: 1180 }, { width: 1180, height: 820 }]) {
  test.describe(`CAL107 — tablette ${viewport.width} × ${viewport.height}`, () => {
    test.use({ viewport })
    test('CAL107 : tracer un toit, poser un obstacle et déplacer un panneau au DOIGT sur tablette', parcoursCal107)
  })
}

async function parcoursCal107({ page }) {
  await gotoLeads(page)
  // Facture + ville ancrent le besoin/GPS (sans ça le devis auto — et donc le
  // builder — refuse de dimensionner, cf. commentaire de `createLead`).
  const name = await createLead(page, { nom: uniq('Tactile CAL107'), facture: 650, ville: 'Casablanca' })
  const leadId = await leadIdByName(page, name)
  // ACAL1346 — sans point de site la carte s'ouvre au niveau du pays (le géocodage de la ville passe par le fournisseur de
  // cartes, injoignable ici) : trois taps à 160 px y tracent des milliers de km², l'atelier refuse le contour et aucun
  // obstacle n'y est posé. On donne au lead son point de site, comme `calepinageVide({ site: true })` plus bas.
  const posePoint = await page.request.patch(`${API_DJANGO}/crm/leads/${leadId}/`, { data: { gps_lat: '33.573100', gps_lng: '-7.589800' } })
  expect(posePoint.ok(), `PATCH /crm/leads/${leadId}/ (${posePoint.status()})`).toBeTruthy()

  // ACAL1346 — en mode lead, la clé de carte vient de `GET /ventes/roof-config/` (`useAtelierBoot.js::boot`), pas du
  // design-context : sans clé le constructeur ne boote pas. Même fond de repli que `carteRefusee` (clé factice, imagerie
  // refusée) au niveau du CONTEXTE : le parcours joue sur toute pile, sans vraie clé, au lieu de se sauter.
  await carteRefusee(page.context())

  await page.goto(`/devis-design/${leadId}`)
  const map = page.locator('#rp9-map')
  await expect(map).toBeVisible({ timeout: 20_000 })
  // ACAL1346 — amenée dans la fenêtre, la carte y TIENT entière (boîte dans la fenêtre, à 1 px près) : aucun toucher
  // ne peut tomber hors écran. Une carte plus haute que la fenêtre est un défaut du produit, nommé ici.
  // La page BOUGE sous la carte (le message « OpenStreetMap n'a pas répondu » s'insère au-dessus, un bouton appuyé fait
  // défiler) : le centre de la carte est donc remesuré JUSTE AVANT chaque toucher, jamais gardé d'une mesure ancienne.
  const { width: largeur, height: hauteur } = page.viewportSize()
  const mesurer = async () => {
    await map.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }))
    return map.boundingBox()
  }
  const tient = (b) => Boolean(b) && b.x >= -1 && b.y >= -1 && b.x + b.width <= largeur + 1 && b.y + b.height <= hauteur + 1
  const centreCarte = async (quand) => {
    // La mise en page se pose encore (message du fournisseur de cartes, barres) : on recentre jusqu'à ce que la carte tienne.
    await expect.poll(async () => tient(await mesurer()), { timeout: 10_000, intervals: [100, 250, 500] }).toBe(true).catch(() => {})
    const b = await mesurer()
    expect(b, 'le canvas de la carte doit avoir une taille').toBeTruthy()
    expect([b.x >= -1, b.y >= -1, b.x + b.width <= largeur + 1, b.y + b.height <= hauteur + 1],
      `${quand} : la carte (${Math.round(b.width)} × ${Math.round(b.height)} en x ${Math.round(b.x)}, y ${Math.round(b.y)}) `
      + `tient dans la fenêtre ${largeur} × ${hauteur}`).toEqual([true, true, true, true])
    expect(b.height, 'au moins 200 px de carte pour le triangle').toBeGreaterThanOrEqual(200)
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
  }
  await centreCarte('à l’ouverture')

  // ── 1) TRACER un toit au doigt : trois taps forment un triangle, le bouton
  // « Terminer le tracé » ferme le contour (même chemin que le double-tap W77,
  // mais sans dépendre de sa fenêtre de temps — plus robuste en CI). ──────────
  const corners = [[-80, -60], [80, -60], [0, 70]]
  // Le tracé tactile pose un sommet par tap ; entre deux taps le délai anti-dblclick
  // (W77, 240 ms) doit s'écouler. On attend une CONDITION observable (le bouton
  // « annuler le dernier point » reflète le sommet posé) plutôt qu'un sommeil fixe.
  const undoPoint = page.locator('#rp9-undo-point')
  for (const [dx, dy] of corners) {
    // La carte VOLE encore vers le point de site à l'ouverture : un coin posé pendant ce vol part avec la carte et le contour
    // se retrouve à des kilomètres (bouton « Terminer » toujours grisé). On attend que le canvas ne change plus.
    await attendreCarteImmobile(page)
    const c = await centreCarte('avant un coin')
    await page.touchscreen.tap(c.x + dx, c.y + dy)
    await expect(undoPoint).toBeEnabled({ timeout: 10_000 })
    await page.waitForFunction(
      (since) => Date.now() - since >= 260, Date.now(), { polling: 50 },
    )
  }
  const finishBtn = page.locator('#rp9-finish')
  await expect(finishBtn).toBeEnabled({ timeout: 10_000 })
  await finishBtn.click() // bouton HTML : un tap fonctionne déjà nativement, geste hors carte
  await expect(page.locator('#rp9-config')).toBeVisible({ timeout: 10_000 })

  // ── 2) POSER un obstacle au doigt : glissé tactile (touchstart→touchmove→
  // touchend) sur la carte, à l'intérieur du toit tracé. ──────────────────────
  const obstacleBtn = page.locator('#rp9-obstacle')
  await expect(obstacleBtn).toBeVisible()
  await obstacleBtn.tap()
  // ACAL1346 — le bouton « Ajouter un obstacle » est sous la carte : l'appuyer fait défiler la page : on ramène
  // la carte dans la fenêtre et on la remesure ; le toit tracé est au même endroit DE LA CARTE.
  const { x: ox, y: oy } = await centreCarte('avant le glissé d’obstacle')
  // Pas de tap d'« amorce » : en mode obstacle un simple tap POSE déjà un obstacle par défaut (20 × 2 m) et SORT du mode ;
  // le glissé qui suit ne dessinerait plus rien. Le geste joué est le glissé seul (touchstart → touchmove → touchend).
  const from = { x: ox - 20, y: oy - 15 }
  const to = { x: ox + 20, y: oy + 15 }
  await page.evaluate(({ from, to }) => {
    const el = document.elementFromPoint(from.x, from.y)
    const dispatch = (type, p) =>
      el?.dispatchEvent(
        new TouchEvent(type, {
          bubbles: true,
          cancelable: true,
          touches: type === 'touchend' ? [] : [new Touch({ identifier: 1, target: el, clientX: p.x, clientY: p.y })],
          changedTouches: [new Touch({ identifier: 1, target: el, clientX: p.x, clientY: p.y })],
        }),
      )
    dispatch('touchstart', from)
    dispatch('touchmove', to)
    dispatch('touchend', to)
  }, { from, to })
  // Un obstacle posé ouvre son panneau d'édition (dimensions saisissables).
  await expect(page.locator('#rp9-obs-edit')).toBeVisible({ timeout: 10_000 })

  // ── 3) DÉPLACER un panneau au doigt en mode « Personnaliser la disposition » :
  // preuve que le glissé tactile pilote bien `layoutEditor.ts` (déjà unifié —
  // W80/W88), sans régression après le câblage CAL107 côté tracé/obstacle. ────
  // ACAL1346 — la disposition EXISTE sur cette page (`BuilderPose.jsx`, `#rp9-layout-window`, montré dès que le toit
  // fermé a un plan) : chaque étape est exigée, aucune ne se saute en silence.
  const layoutToggle = page.locator('#rp9-layout-toggle')
  await expect(layoutToggle, 'le toit fermé ouvre « Personnaliser la disposition »').toBeVisible({ timeout: 10_000 })
  await expect(layoutToggle, 'le toit tracé porte des panneaux à déplacer').toBeEnabled()
  await layoutToggle.tap()
  await expect(layoutToggle).toHaveAttribute('aria-pressed', 'true')
  // Le plan tactile des emplacements vit dans le volet « Réglages avancés » (replié hors mode Expert) :
  // l'installateur le DÉPLIE d'un toucher, comme ici, avant de toucher un panneau.
  const avance = page.locator('#rp9-layout-avance')
  if (!(await avance.evaluate((d) => d.open))) await avance.locator('summary').tap()
  await expect(avance).toHaveJSProperty('open', true)
  const cell = page.locator('.rp9-layout-cell[data-occupied="true"]').first()
  await expect(cell, 'le plan montre au moins un panneau posé').toBeVisible({ timeout: 10_000 })
  // Un tap sur une cellule occupée la sélectionne (repli tactile documenté
  // en W69) — preuve que le geste tactile atteint bien la disposition.
  await cell.tap()
  await expect(cell, 'le tap sélectionne le panneau').toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#rp9-layout-note')).toHaveText(/Panneau sélectionné/)
}

// ════════════════════════════════════════════════════════════════════════════
// ACAL988 — la matrice des GESTES DE CARTE (garde K-GESTE), une ligne (test.step) par geste et par appareil :
//   souris 1440×900 : molette, molette + Alt, clic coin, double-clic de fermeture, glisser un coin, « + » / « − »,
//                     plein écran ;
//   iPhone 390×844 (Chromium tactile, puis WebKit iPhone 13 si le navigateur est installé) : clic (tap) coin,
//                     « + » / « − », plein écran, un doigt (la page défile), deux doigts (la carte bouge), pincer, glisser un coin.
// Chaque échec nomme le geste ET l'appareil. Fond de repli (comme calepinage-mesures-ecran.spec.js) : clé de carte
// factice, aucune imagerie. La carte n'expose ni zoom ni centre : ils se LISENT par le document que l'atelier
// enregistre — on pose trois coins à des pixels fixes, on enregistre, et les degrés par pixel (zoom) et la
// position du premier coin (déplacement) se lisent dans `roof_layout.outline` ([lat, lng]).
// ════════════════════════════════════════════════════════════════════════════
const CAL = `${API_DJANGO}/calepinage`
const SCHEMA_LAYOUT = join(dirname(fileURLToPath(import.meta.url)), '../../backend/django_core/apps/calepinage/contract_samples/roof_layout_v2.schema.json')
const T120 = { timeout: 120_000 }

async function carteRefusee(context) {
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    try {
      const reelle = await route.fetch()
      const corps = await reelle.json()
      corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-acal988', mapboxToken: null }
      await route.fulfill({ response: reelle, json: corps })
    } catch { /* page ou contexte fermés pendant la requête : rien à servir */ }
  })
  // ACAL1346 — l'atelier d'un LEAD (`/devis-design/:id`) lit sa clé sur `/ventes/roof-config/` : même clé factice.
  await context.route(/\/ventes\/roof-config\/(\?|$)/, (route) => route.fulfill({
    json: { available: true, maptilerKey: 'cle-factice-acal988', mapboxToken: null },
  }))
  await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({
    status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}',
  }))
}

// Calepinage jetable, SANS toit (la carte est vide : on y trace), créé par l'API (plus fiable que le formulaire).
// `layout` = le toit posé PAR L'API (document d'exemple du contrat roof_layout_v2, comme calepinage-mesures-ecran.spec.js) :
// l'étape Panneaux a alors un toit à montrer.
async function calepinageVide(request, { layout = false, site = false } = {}) {
  const lead = await lireJson(await request.post(`${API_DJANGO}/crm/leads/`, {
    ...T120,
    // ACAL1346 — `site` : un point de site (comme calepinage-maquettes.banc.js). Sans lui la carte s'ouvre au niveau du pays,
    // trois coins à 120 px y tracent des milliers de km² et l'atelier refuse la surface (« le tracé dépasse 10 hectares ») :
    // aucun coin ne s'y glisse. La matrice à la souris le demande ; les autres scénarios gardent la carte sans épingle.
    data: { nom: uniq('ACAL988'), ville: 'Casablanca', telephone: telephoneMobileUnique(), type_installation: 'residentiel', facture_hiver: '800',
      ...(site ? { gps_lat: '33.573100', gps_lng: '-7.589800' } : {}) },
  }), 'lead')
  const cal = await lireJson(await request.post(`${CAL}/calepinages/`, { ...T120, data: { lead: lead.id, titre: uniq('ACAL988') } }), 'calepinage')
  await lireJson(await request.get(`${CAL}/calepinages/${cal.id}/design-context/`, T120), 'design-context (amorce)')
  if (layout) {
    const lu = await lireJson(await request.get(`${CAL}/calepinages/${cal.id}/layout/`, T120), 'layout')
    const document = JSON.parse(readFileSync(SCHEMA_LAYOUT, 'utf8')).exemple
    // ACAL1346 — l'exemple donne ses pans en MÈTRES, refusés depuis ACAL2167 (plus de 10 hectares) : les deux pans sont
    // posés sur le contour ([lng, lat]), comme dans calepinage-mesures-ecran.spec.js (ACAL1824).
    const [[lat0, lng0], , [lat1, lng1]] = document.outline
    const milieu = (lat0 + lat1) / 2
    const pan = (a, b) => [[lng0, a], [lng1, a], [lng1, b], [lng0, b]]
    document.zones[0] = { ...document.zones[0], vertices: pan(lat0, milieu), obstacles: [] }
    document.zones[1] = { ...document.zones[1], vertices: pan(milieu, lat1) }
    Object.assign(document, { exclusionZones: [], measurements: [] })
    delete document.underlay
    await lireJson(await request.post(`${CAL}/calepinages/${cal.id}/layout/`, {
      ...T120, headers: { 'If-Match': `"${lu.empreinte_document || ''}"` }, data: { roof_layout: document },
    }), 'écriture du layout')
  }
  return cal.id
}

// ACAL1346 — sous WebKit, un `goto` est parfois interrompu par la redirection de l'application (« Navigation interrupted
// by another navigation ») : la page d'arrivée est la bonne, le geste d'aller y a seulement été coupé. Un seul nouvel essai,
// et seulement pour CE message : toute autre erreur de navigation reste un échec.
async function allerSansInterruption(page, url) {
  try {
    await page.goto(url)
  } catch (e) {
    if (!/interrupted by another navigation|NS_BINDING_ABORTED|frame was detached/i.test(String(e?.message))) throw e
    await page.goto(url)
  }
}

// Ouvre l'atelier, attend que la carte ait démarré, amène la carte dans la fenêtre. Renvoie la liste vivante des
// `pageerror` (un geste qui lève une exception est un échec nommé).
async function ouvrirAtelierGestes(page, id) {
  const erreurs = []
  // Les échecs réseau d'arrière-plan (sondes de notifications pendant un redémarrage du serveur : « due to access
  // control checks » sous WebKit) ne sont pas des exceptions de geste.
  page.on('pageerror', (e) => { if (!/access control checks|Failed to fetch|Load failed|NetworkError/.test(e.message)) erreurs.push(e.message) })
  await allerSansInterruption(page, '/apps')
  await expect(page.getByRole('heading', { name: 'Mes applications' })).toBeVisible({ timeout: 30_000 })
  // Coque (22/11) : ce test agit sur les contrôles du constructeur — en expert ils sont tous visibles, comme avant.
  await allerSansInterruption(page, `/calepinage/${id}?mode=expert`)
  await expect.poll(() => page.evaluate(() => Boolean(window.__taqinorRoofBooted)), { timeout: 240_000 }).toBe(true)
  await expect(page.locator('#rp9-status')).not.toHaveText(/^Chargement/)
  await page.locator('#rp9-map canvas').first().scrollIntoViewIfNeeded()
  await page.waitForLoadState('networkidle').catch(() => {})
  return erreurs
}

// Trois coins à des pixels FIXES dans la zone libre de la carte (là où le canvas reçoit le clic, ni puce ni
// contrôle) : A, B à 120 px à droite de A, C à 90 px sous B. Renvoie leurs coordonnées d'écran.
// `depart` (coin A déjà posé) + `exclure` (boîte [haut, bas] de la paire « Annuler / Terminer », apparue au premier
// coin) : on ne cherche plus que B (toujours 120 px à droite de A, l'échelle se lit sur cet écart) et C, hors de cette boîte.
// ACAL1346 — haut de la carte une fois stable (la barre « Modifications non enregistrées » et la bannière « Site non
// localisé » font grandir l'en-tête : la carte descend). Trois lectures identiques à 150 ms d'écart.
async function hautCarteStable(page) {
  const lire = () => page.locator('#rp9-map canvas').first().evaluate((el) => el.getBoundingClientRect().top)
  let dernier = null
  let n = 0
  await expect.poll(async () => {
    const h = await lire()
    n = h === dernier ? n + 1 : 0
    dernier = h
    return n >= 2
  }, { intervals: [150], timeout: 10_000 }).toBe(true)
  return dernier
}

async function coinsLibres(page, { depart = null, exclure = null } = {}) {
  if (!depart) await hautCarteStable(page)
  const libres = await page.evaluate(({ depart, exclure }) => {
    const canvas = document.querySelector('#rp9-map canvas')
    const b = canvas.getBoundingClientRect()
    const ok1 = (x, y) => document.elementFromPoint(x, y) === canvas && !(exclure && y > exclure[0] && y < exclure[1] && x > exclure[2] && x < exclure[3])
    // Un doigt couvre ~16 px : le coin se pose à plus de 16 px de toute pièce (boussole, plein écran, zoom, consigne).
    const ok = (x, y) => ok1(x, y) && ok1(x - 16, y) && ok1(x + 16, y) && ok1(x, y - 16) && ok1(x, y + 16)
    const bas = Math.min(b.bottom, innerHeight) - 20
    if (depart) {
      // B reste à 120 px à droite de A (l'échelle se lit sur cet écart ; la longitude ne dépend pas de y). Au téléphone la
      // carte visible est une bande : C se cherche n'importe où de libre, hors de l'alignement A-B.
      const x = depart.x + 120
      for (let y = Math.max(b.top, 0) + 20; y < bas; y += 10) {
        if (!ok(x, y)) continue
        for (let y2 = Math.max(b.top, 0) + 20; y2 < bas; y2 += 10) {
          for (let x2 = b.left + 20; x2 < b.right - 20; x2 += 10) {
            const croix = Math.abs((x - depart.x) * (y2 - depart.y) - (y - depart.y) * (x2 - depart.x))
            if (croix >= 3000 && Math.hypot(x2 - x, y2 - y) >= 40 && Math.hypot(x2 - depart.x, y2 - depart.y) >= 40 && ok(x2, y2)) return [[depart.x, depart.y], [x, y], [x2, y2]]
          }
        }
      }
      return null
    }
    for (let y = Math.max(b.top, 0) + 20; y < Math.min(b.bottom, innerHeight) - 100; y += 10) {
      for (let x = b.left + 20; x < b.right - 140; x += 10) {
        if (ok(x, y) && ok(x + 120, y) && ok(x + 120, y + 90) && ok(x + 60, y + 45)) return [[x, y], [x + 120, y], [x + 120, y + 90]]
      }
    }
    return null
  }, { depart, exclure })
  expect(libres, 'une zone libre de 120×90 px sur la carte').toBeTruthy()
  return libres.map(([x, y]) => ({ x, y }))
}

// Geste « clic coin » ×3, puis fermeture du contour (double-clic sur le dernier coin à la souris ; « Terminer le
// tracé » au doigt). `poser` = (x, y) => Promise : clic souris ou tap. Renvoie les coins réellement posés.
// ACAL1346 — la paire « Annuler / Terminer » apparaît au premier coin, EN PLEIN dans la zone libre mesurée avant lui
// (au téléphone la carte visible ne fait que 200 px) : le premier coin posé, on la mesure et B, C s'écartent d'elle.
async function poserCoins(page, coins, poser) {
  // La carte peut encore descendre entre le plan des coins et le premier tap (sous-titre du dossier qui arrive, bannière
  // « Site non localisé ») : on replanifie sur la carte stable, tout juste avant de poser.
  await attendreCarteImmobile(page) // un tap posé pendant l'inertie du geste précédent n'est pas pris comme un coin
  coins = await coinsLibres(page)
  const haut0 = await page.locator('#rp9-map canvas').first().evaluate((el) => el.getBoundingClientRect().top)
  for (let i = 0; i < 3; i++) {
    // Un tap posé trop près du précédent (ou pendant un rendu de la carte) peut n'être pas pris comme un coin : on le
    // reconnaît à la carte qui ne change pas (le coin et son segment se dessinent), et on le repose UNE fois.
    const canvas = page.locator('#rp9-map canvas').first()
    const lire = async () => (await canvas.screenshot({ animations: 'disabled' })).toString('base64')
    for (let essai = 0; essai < 2; essai++) {
      const avant = await lire()
      await poser(coins[i].x, coins[i].y)
      const pris = await expect.poll(lire, { intervals: [150], timeout: 4_000 }).not.toBe(avant).then(() => true, () => false)
      if (pris) break
    }
    await expect(page.locator('#rp9-undo-point')).toBeVisible()
    if (i === 0) {
      // ACAL1346 — le premier coin fait apparaître la barre « Modifications non enregistrées » : l'en-tête grandit et la
      // carte descend (43 px à 390×844). On attend qu'elle ne bouge plus, puis le premier coin se relit décalé d'autant.
      const dernier = await hautCarteStable(page)
      coins = [{ x: coins[0].x, y: coins[0].y + (dernier - haut0) }, coins[1], coins[2]]
      // La paire « Annuler / Terminer » se redimensionne encore après le premier coin (Terminer s'active, la consigne
      // change) : on attend que sa boîte ne bouge plus avant de la mesurer.
      let boite = null
      let avant = ''
      let egales = 0
      await expect.poll(async () => {
        boite = await page.locator('#rp9-finish').evaluate((el) => {
          const r = el.parentElement.getBoundingClientRect()
          return [r.top - 52, r.bottom + 4, r.left - 4, r.right + 4] // la paire s'ancre par le bas : si « Terminer » passe à la ligne, elle monte de 44 + 8 px
        })
        const cle = JSON.stringify(boite)
        egales = cle === avant ? egales + 1 : 0
        avant = cle
        return egales >= 2
      }, { intervals: [150], timeout: 10_000 }).toBe(true)
      coins = await coinsLibres(page, { depart: coins[0], exclure: boite })
    }
    await page.waitForFunction((depuis) => Date.now() - depuis >= 300, Date.now(), { polling: 50 }) // anti-double-clic (W77)
  }
  return coins
}

async function tracerContour(page, coins, poser, { doubleClic = false } = {}) {
  coins = await poserCoins(page, coins, poser)
  await expect(page.locator('#rp9-finish')).toBeEnabled()
  if (doubleClic) await page.mouse.dblclick(coins[2].x, coins[2].y)
  else await page.locator('#rp9-finish').click()
  // ACAL1346 — au téléphone le tiroir du bas est replié et son corps (`#rp9-config`) n'est pas affiché (coque, 56) :
  // on le déplie pour lire la configuration du toit, puis on le replie pour rendre la carte aux gestes qui suivent.
  const poignee = page.locator('.cal-tiroir-poignee')
  const replie = (await poignee.count()) > 0 && (await poignee.getAttribute('aria-expanded')) === 'false'
  if (replie) await poignee.click()
  await expect(page.locator('#rp9-config')).toBeVisible()
  if (replie) {
    await poignee.click()
    await expect(poignee).toHaveAttribute('aria-expanded', 'false')
  }
  await expect(page.locator('#rp9-finish')).toBeDisabled() // contour fermé
  return coins
}

// Enregistre et relit le contour : [[lat, lng], …] dans l'ordre des coins posés.
async function contourEnregistre(page, id) {
  // On attend la réponse de l'écriture du document (sinon la relecture rendrait l'enregistrement précédent).
  const ecriture = page.waitForResponse((r) => /\/calepinages\/\d+\/layout\/$/.test(r.url()) && r.request().method() === 'POST', { timeout: 60_000 })
  await page.getByTestId('cal-barre-projet').getByTestId('cal-enregistrer-calepinage') // ACAL1286 : dans le bandeau du projet
    .getByRole('button', { name: /Enregistrer le calepinage/ }).click({ timeout: 90_000 })
  // ACAL1346 — un refus se lit avec SA raison (le corps servi nomme le champ) : jamais un « 400 » seul.
  const reponse = await ecriture
  expect(reponse.status(), `écriture du document de conception : ${reponse.status() < 300 ? '' : await reponse.text()}`).toBeLessThan(300)
  await expect(page.getByTestId('cal-erreur-enregistrement')).toHaveCount(0, { timeout: 30_000 })
  let contour = null
  await expect.poll(async () => {
    const lu = await lireJson(await page.request.get(`${CAL}/calepinages/${id}/layout/`, T120), 'layout')
    contour = lu?.roof_layout?.outline ?? null
    return Array.isArray(contour) ? contour.length : 0
  }, { intervals: [750], timeout: 60_000 }).toBeGreaterThanOrEqual(3)
  return contour
}

// Attend que la carte ait fini de bouger (animation de zoom, inertie) : trois captures du canvas, espacées de
// 250 ms, identiques. `deRef` = capture d'avant le geste : on attend d'abord (au plus 4 s) que la carte ait
// changé — un geste sans effet visible (Alt + molette hors calage) ne change rien et ne doit pas échouer.
async function attendreCarteImmobile(page, deRef = null) {
  const canvas = page.locator('#rp9-map canvas').first()
  const lire = async () => (await canvas.screenshot({ animations: 'disabled' })).toString('base64')
  if (deRef) await expect.poll(lire, { intervals: [100], timeout: 4_000 }).not.toBe(deRef).catch(() => {})
  let derniere = null
  let identiques = 0
  await expect.poll(async () => {
    const cette = await lire()
    identiques = cette === derniere ? identiques + 1 : 0
    derniere = cette
    return identiques
  }, { intervals: [250], timeout: 30_000, message: 'la carte finit de bouger' }).toBeGreaterThanOrEqual(2)
}

// Défilement de la page : l'ERP défile dans son conteneur de contenu (jamais `window`) — on lit le premier
// ancêtre défilant de la carte, à défaut `window.scrollY`.
async function defilement(page) {
  return page.evaluate(() => {
    for (let el = document.querySelector('#rp9-map')?.parentElement; el; el = el.parentElement) {
      const o = getComputedStyle(el).overflowY
      if ((o === 'auto' || o === 'scroll') && el.scrollHeight > el.clientHeight + 1) return el.scrollTop
    }
    return window.scrollY
  })
}

// Centre de la partie VISIBLE de la carte (là où l'on applique un geste).
async function centreCarte(page) {
  const b = await page.locator('#rp9-map canvas').first().boundingBox()
  const haut = Math.max(b.y, 0)
  // ACAL1346 — au téléphone le tiroir du bas recouvre le pied du canvas : la partie visible s'arrête à son bord haut.
  const tiroir = await page.locator('#rp9-studio-inspecteur[data-tiroir="1"]').boundingBox().catch(() => null)
  const bas = Math.min(b.y + b.height, page.viewportSize().height, tiroir ? tiroir.y : Infinity)
  return { x: b.x + b.width / 2, y: haut + (bas - haut) / 2, demi: (bas - haut) / 2 }
}

// Une carte VIERGE par mesure (« Effacer » ne rend pas le contour : une fois fermé, la carte n'accepte plus de
// coin) : on ouvre un calepinage neuf, on applique le geste sur la carte vide, puis on pose trois coins à des
// pixels fixes et on lit le document enregistré. La vue de départ de la carte est la même à chaque ouverture : les
// degrés par pixel (zoom, plus petit = plus proche) et la position du coin A se comparent d'une carte à l'autre.
async function mesurerApres(page, poser, appliquer = null, options = {}, nom = '') {
  const id = await calepinageVide(page.request, { site: Boolean(options.site) })
  const erreurs = await ouvrirAtelierGestes(page, id)
  if (appliquer) await appliquer(erreurs)
  const coins = await coinsLibres(page)
  const poses = await tracerContour(page, coins, poser, options)
  const contour = await contourEnregistre(page, id)
  const echelle = Math.abs(contour[1][1] - contour[0][1]) / 120
  console.log(`[ACAL988] mesure ${nom || 'carte'} : ${echelle.toExponential(3)} deg/px, coin A ${contour[0].map((v) => v.toFixed(5)).join(' ; ')}`)
  return { id, erreurs, coins: poses, contour, echelle, coinA: contour[0] }
}

// « + » ou « − » : le CENTRE du bouton reçoit le clic de zoom, pas la puce « Plein écran » (T1-F1-002).
async function centreRecoitLeClic(page, classe) {
  const bouton = page.locator(`.${classe}`)
  await bouton.scrollIntoViewIfNeeded()
  return bouton.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const sous = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
    return { recu: Boolean(sous && (sous === el || el.contains(sous))), sous: sous ? `${sous.tagName}#${sous.id}` : null }
  })
}

// Plein écran : l'enveloppe remplit la fenêtre (T1-T1-008 : 0 px sur iOS), puis revient.
async function gestePleinEcran(page, appareil, cliquer) {
  const puce = page.getByTestId('rp9-plein-ecran-toggle')
  await puce.scrollIntoViewIfNeeded()
  await cliquer(puce)
  const enveloppe = page.getByTestId('rp9-map-wrap')
  await expect(enveloppe, `geste « plein écran » (${appareil}) : l'enveloppe passe en plein écran`).toHaveAttribute('data-plein-ecran', '1')
  await expect.poll(async () => enveloppe.evaluate((el) => {
    const r = el.getBoundingClientRect()
    return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)].join(',') === `0,0,${window.innerWidth},${window.innerHeight}`
  }), { message: `geste « plein écran » (${appareil}) : l'enveloppe remplit la fenêtre` }).toBe(true)
  await cliquer(puce)
  await expect(enveloppe, `geste « plein écran » (${appareil}) : retour`).toHaveAttribute('data-plein-ecran', '0')
}

// ACAL1346 — glisser le coin A de (+45, +30) px. Le contour fermé, l'atelier RECADRE le toit dans la zone libre
// (ACAL1801) : le coin n'est plus au pixel posé ; sa place à l'écran se lit par la carte (sonde `sondeCarte`).
async function glisserCoin(page, base, appareil, glisser) {
  await expect.poll(() => page.evaluate(() => { const m = window.__carte440?.(); return Boolean(m) && !m.isMoving() }), T120).toBe(true)
  const a = await page.evaluate(([lat, lng]) => {
    const m = window.__carte440()
    const [p, r] = [m.project([lng, lat]), m.getContainer().getBoundingClientRect()]
    return { x: r.left + p.x, y: r.top + p.y }
  }, base.coinA)
  const { width: l, height: h } = page.viewportSize()
  expect(a.x > 0 && a.x < l && a.y > 0 && a.y < h, `geste « glisser un coin » (${appareil}) : coin A dans la fenêtre (${Math.round(a.x)}, ${Math.round(a.y)})`).toBe(true)
  await glisser(a, { x: a.x + 45, y: a.y + 30 })
  const contour = await contourEnregistre(page, base.id)
  expect(contour[0], `geste « glisser un coin » (${appareil}) : le premier coin a bougé`).not.toEqual(base.coinA)
  expect(contour.slice(1), `geste « glisser un coin » (${appareil}) : les autres coins n'ont pas bougé`).toEqual(base.contour.slice(1))
}

// Une ligne de la matrice : `test.step` nommé par le geste, avec sa durée (pour trouver le geste qui traîne).
const etape = (nom, corps) => test.step(nom, async () => {
  const debut = Date.now()
  try { await corps() } finally { console.log(`[ACAL988] ${nom} : ${Math.round((Date.now() - debut) / 1000)} s`) }
})

const SOURIS = 'souris 1440×900'
const IPHONE = 'iPhone 390×844'

// Doigts : chaque trajet {de, vers} ; `pas` étapes de touchMove entre le toucher et le relâchement (protocole
// DevTools : seul moyen de jouer deux doigts ; Chromium seulement).
async function doigts(page, trajets, pas = 10) {
  const cdp = await page.context().newCDPSession(page)
  const points = (t) => trajets.map((d, i) => ({ id: i, x: d.de.x + (d.vers.x - d.de.x) * t, y: d.de.y + (d.vers.y - d.de.y) * t }))
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(0) })
  for (let i = 1; i <= pas; i += 1) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(i / pas) })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await cdp.detach()
}

test.describe('ACAL988 — gestes de carte à la souris (bureau)', () => {
  test.use({ viewport: { width: 1440, height: 900 }, hasTouch: false })

  test('la matrice des gestes à la souris', async ({ page }) => {
    test.setTimeout(900_000)
    await carteRefusee(page.context())
    await page.context().addInitScript(sondeCarte) // la carte de l'atelier, pour retrouver un coin après le recadrage du toit
    const clic = (x, y) => page.mouse.click(x, y)
    const sansErreur = (erreurs, geste) => expect(erreurs, `geste « ${geste} » (${SOURIS}) : aucun pageerror`).toEqual([])

    // Carte de référence : clic coin ×3 puis double-clic de fermeture (le contour se ferme, « Terminer » se grise).
    let base = null
    await etape('geste « clic coin » + « double-clic de fermeture »', async () => {
      base = await mesurerApres(page, clic, null, { doubleClic: true, site: true })
      expect(base.echelle, `geste « clic coin » (${SOURIS}) : trois coins posés où l'on clique`).toBeGreaterThan(0)
      sansErreur(base.erreurs, 'clic coin / double-clic de fermeture')
    })

    await etape('geste « glisser un coin »', async () => {
      await glisserCoin(page, base, SOURIS, async (a, b) => {
        await page.mouse.move(a.x, a.y)
        await page.mouse.down()
        await page.mouse.move(b.x, b.y, { steps: 12 })
        await page.mouse.up()
      })
      sansErreur(base.erreurs, 'glisser un coin')
    })

    await etape('geste « plein écran »', async () => {
      await gestePleinEcran(page, SOURIS, (b) => b.click())
      sansErreur(base.erreurs, 'plein écran')
    })

    let vMolette = null
    await etape('geste « molette » (la carte zoome, la page ne défile pas)', async () => {
      let depart = null
      const v = vMolette = await mesurerApres(page, clic, async () => {
        const c = await centreCarte(page)
        const avantGeste = await page.locator('#rp9-map canvas').first().screenshot({ animations: 'disabled' })
        depart = await defilement(page) // après la capture, qui peut elle-même faire défiler la page
        await page.mouse.move(c.x, c.y)
        await page.mouse.wheel(0, -500)
        await attendreCarteImmobile(page, avantGeste.toString('base64')) // fin de l'animation de zoom
        expect(await defilement(page), `geste « molette » (${SOURIS}) : la page ne défile pas`).toBe(depart)
      }, { site: true })
      expect(v.echelle, `geste « molette » (${SOURIS}) : la molette zoome (degrés par pixel ${base.echelle} -> ${v.echelle})`)
        .toBeLessThan(base.echelle * 0.9)
      sansErreur(v.erreurs, 'molette')
    })

    // Molette + Alt (rotation du fond hors mode calage : sans effet, jamais une exception — T1-F1-001) : jouée sur la
    // carte déjà mesurée, sans ouvrir une page de plus.
    await etape('geste « molette + Alt »', async () => {
      const c = await centreCarte(page)
      await page.keyboard.down('Alt')
      await page.mouse.move(c.x, c.y)
      await page.mouse.wheel(0, 300)
      await page.keyboard.up('Alt')
      await attendreCarteImmobile(page)
      await expect(page.locator('#rp9-map canvas').first(), `geste « molette + Alt » (${SOURIS}) : la carte reste affichée`).toBeVisible()
      sansErreur(vMolette.erreurs, 'molette + Alt')
    })

    for (const [sens, classe, plusPetit] of [['+', 'maplibregl-ctrl-zoom-in', true], ['−', 'maplibregl-ctrl-zoom-out', false]]) {
      await etape(`geste « ${sens} »`, async () => {
        const v = await mesurerApres(page, clic, async () => {
          const cible = await centreRecoitLeClic(page, classe)
          expect(cible.recu, `geste « ${sens} » (${SOURIS}) : le centre du bouton reçoit le clic (reçu par ${cible.sous})`).toBe(true)
          const avantGeste = (await page.locator('#rp9-map canvas').first().screenshot({ animations: 'disabled' })).toString('base64')
          await page.locator(`.${classe}`).click()
          await attendreCarteImmobile(page, avantGeste)
        }, { site: true })
        const ok = plusPetit ? v.echelle < base.echelle * 0.9 : v.echelle > base.echelle * 1.1
        expect(ok, `geste « ${sens} » (${SOURIS}) : le zoom change dans le bon sens (${base.echelle} -> ${v.echelle})`).toBe(true)
        sansErreur(v.erreurs, sens)
      })
    }
  })
})

test.describe('ACAL988 — gestes de carte au doigt (iPhone)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })

  test('la matrice des gestes au doigt', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'les gestes à deux doigts passent par le protocole DevTools (Chromium seulement)')
    test.setTimeout(900_000)
    await carteRefusee(page.context())
    await page.context().addInitScript(sondeCarte) // ACAL1346 : le coin A recadré, pour « glisser un coin » au doigt
    const taper = (x, y) => page.touchscreen.tap(x, y)
    const sansErreur = (erreurs, geste) => expect(erreurs, `geste « ${geste} » (${IPHONE}) : aucun pageerror`).toEqual([])

    let base = null
    await etape('geste « clic coin » (tap)', async () => {
      base = await mesurerApres(page, taper, null, { site: true })
      expect(base.echelle, `geste « clic coin » (${IPHONE}) : trois taps posent trois coins`).toBeGreaterThan(0)
      sansErreur(base.erreurs, 'clic coin')
    })

    await etape('geste « plein écran » (tap)', async () => {
      await gestePleinEcran(page, IPHONE, (b) => b.tap())
      sansErreur(base.erreurs, 'plein écran')
    })

    await etape('geste « un doigt : la page défile »', async () => {
      await page.locator('#rp9-map canvas').first().scrollIntoViewIfNeeded()
      const c = await centreCarte(page)
      const avant = await defilement(page)
      const amplitude = Math.min(120, Math.floor(c.demi) - 10) // la carte visible est une bande de ~160 px au téléphone
      await doigts(page, [{ de: { x: c.x, y: c.y + amplitude }, vers: { x: c.x, y: c.y - amplitude } }])
      await expect.poll(() => defilement(page), { message: `geste « un doigt » (${IPHONE}) : la page défile` }).toBeGreaterThan(avant + 20)
      sansErreur(base.erreurs, 'un doigt')
    })

    await etape('geste « deux doigts : la carte bouge »', async () => {
      let haut = null
      const v = await mesurerApres(page, taper, async () => {
        const c = await centreCarte(page)
        const avantGeste = (await page.locator('#rp9-map canvas').first().screenshot({ animations: 'disabled' })).toString('base64')
        haut = await defilement(page) // après la capture : elle fait elle-même défiler la page (8 px) avant le geste
        await doigts(page, [
          { de: { x: c.x - 40, y: c.y }, vers: { x: c.x - 40, y: c.y + 80 } },
          { de: { x: c.x + 40, y: c.y }, vers: { x: c.x + 40, y: c.y + 80 } },
        ])
        await attendreCarteImmobile(page, avantGeste)
        expect(await defilement(page), `geste « deux doigts » (${IPHONE}) : la page ne défile pas`).toBe(haut)
      }, { site: true })
      expect(v.coinA, `geste « deux doigts » (${IPHONE}) : la carte a bougé sous les mêmes pixels`).not.toEqual(base.coinA)
      expect(Math.abs(v.echelle / base.echelle - 1), `geste « deux doigts » (${IPHONE}) : le zoom ne change pas`).toBeLessThan(0.05)
      sansErreur(v.erreurs, 'deux doigts')
    })

    await etape('geste « pincer »', async () => {
      const v = await mesurerApres(page, taper, async () => {
        const c = await centreCarte(page)
        const avantGeste = (await page.locator('#rp9-map canvas').first().screenshot({ animations: 'disabled' })).toString('base64')
        await doigts(page, [
          { de: { x: c.x - 20, y: c.y }, vers: { x: c.x - 100, y: c.y } },
          { de: { x: c.x + 20, y: c.y }, vers: { x: c.x + 100, y: c.y } },
        ])
        await attendreCarteImmobile(page, avantGeste)
      }, { site: true })
      expect(v.echelle, `geste « pincer » (${IPHONE}) : écarter deux doigts zoome (${base.echelle} -> ${v.echelle})`)
        .toBeLessThan(base.echelle * 0.9)
      sansErreur(v.erreurs, 'pincer')
    })

    for (const [sens, classe, plusPetit] of [['+', 'maplibregl-ctrl-zoom-in', true], ['−', 'maplibregl-ctrl-zoom-out', false]]) {
      await etape(`geste « ${sens} » (tap)`, async () => {
        const v = await mesurerApres(page, taper, async () => {
          const cible = await centreRecoitLeClic(page, classe)
          expect(cible.recu, `geste « ${sens} » (${IPHONE}) : le centre du bouton reçoit le tap (reçu par ${cible.sous})`).toBe(true)
          const avantGeste = (await page.locator('#rp9-map canvas').first().screenshot({ animations: 'disabled' })).toString('base64')
          await page.locator(`.${classe}`).tap()
          await attendreCarteImmobile(page, avantGeste)
        }, { site: true })
        const ok = plusPetit ? v.echelle < base.echelle * 0.9 : v.echelle > base.echelle * 1.1
        expect(ok, `geste « ${sens} » (${IPHONE}) : le zoom change dans le bon sens (${base.echelle} -> ${v.echelle})`).toBe(true)
        sansErreur(v.erreurs, sens)
      })
    }

    // ACAL1346 — la poignée d'un coin se déplace au DOIGT (un doigt posé SUR le coin le tire, la page ne défile pas) ;
    // carte neuve centrée sur le site (comme à la souris), sans toucher la référence des gestes de zoom ci-dessus.
    await etape('geste « glisser un coin » (doigt)', async () => {
      const v = await mesurerApres(page, taper, null, { site: true })
      await glisserCoin(page, v, IPHONE, (a, b) => doigts(page, [{ de: a, vers: b }], 12))
      sansErreur(v.erreurs, 'glisser un coin (doigt)')
    })
  })
})

// ACAL1272 — « Terminer le tracé » et « Annuler le dernier point » pendant le tracé : chacun sur UNE ligne, entier
// dans la fenêtre, au moins 44 × 44 px (téléphone 390 × 664 et tablette portrait 820 × 1180). Avant : un bandeau
// absolu ancré à 50 % sans largeur rendait des colonnes de 56-67 px de large, « Terminer » à x = −25 px.
for (const [nom, viewport] of [['téléphone 390×664', { width: 390, height: 664 }], ['tablette 820×1180', { width: 820, height: 1180 }]]) {
  test.describe(`ACAL1272 — boutons du tracé (${nom})`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true })

    test('Terminer et Annuler : une ligne, entiers, ≥ 44 px', async ({ page }) => {
      test.setTimeout(600_000)
      await carteRefusee(page.context())
      const id = await calepinageVide(page.request)
      await ouvrirAtelierGestes(page, id)
      await poserCoins(page, await coinsLibres(page), (x, y) => page.touchscreen.tap(x, y))
      await expect(page.locator('#rp9-finish')).toBeEnabled()
      for (const sel of ['#rp9-finish', '#rp9-undo-point']) {
        const m = await page.locator(sel).evaluate((el) => {
          const r = el.getBoundingClientRect()
          const plage = document.createRange()
          plage.selectNodeContents(el)
          const lignes = new Set([...plage.getClientRects()].map((l) => Math.round(l.top))).size
          return { x: r.left, droite: r.right, l: r.width, h: r.height, lignes, largeur: window.innerWidth }
        })
        expect(m.lignes, `${sel} (${nom}) : le libellé tient sur une ligne`).toBe(1)
        expect(m.x, `${sel} (${nom}) : entier à gauche`).toBeGreaterThanOrEqual(0)
        expect(m.droite, `${sel} (${nom}) : entier à droite`).toBeLessThanOrEqual(m.largeur)
        expect(Math.min(m.l, m.h), `${sel} (${nom}) : cible d'au moins 44 × 44 px`).toBeGreaterThanOrEqual(44)
      }
    })
  })
}

// ACAL2166 clause 4 (lot 90, B20) — Expert : la consigne du tracé se lit en entier dès l'ouverture (jamais sous le tiroir) et garde sa
// place du premier au dernier coin. Avant, à 390 × 844 : moitié cachée à l'ouverture, −33 px au premier coin, +52 px au troisième.
for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  const auDoigt = viewport.width < 640
  test.describe(`ACAL2166 — consigne du tracé (${viewport.width}×${viewport.height})`, () => {
    test.use({ viewport, hasTouch: auDoigt, isMobile: auDoigt })

    test('entière à l’ouverture, immobile du premier au dernier coin', async ({ page }) => {
      test.setTimeout(600_000)
      await carteRefusee(page.context())
      const id = await calepinageVide(page.request, { site: true })
      await allerSansInterruption(page, `/calepinage/${id}?mode=expert`)
      await expect.poll(() => page.evaluate(() => Boolean(window.__taqinorRoofBooted)), { timeout: 240_000 }).toBe(true)
      const consigne = page.locator('#rp9-etat-vide')
      await expect(consigne).toContainText('Localisez le toit')
      await hautCarteStable(page)
      const cachee = () => page.evaluate(() => {
        const c = document.querySelector('#rp9-etat-vide').getBoundingClientRect()
        const bas = document.querySelector('.cal-panneau-etape[data-tiroir="1"]:not([hidden])')?.getBoundingClientRect().top ?? innerHeight
        const haut = document.querySelector('[data-testid="cal-barre-projet"]').getBoundingClientRect().bottom
        return Math.round(Math.max(0, c.bottom - bas) + Math.max(0, haut - c.top))
      })
      await expect.poll(cachee, { message: 'px de la consigne cachés à l’ouverture', timeout: 10_000 }).toBe(0)
      const hauts = []
      await poserCoins(page, await coinsLibres(page), async (x, y) => {
        await (auDoigt ? page.touchscreen.tap(x, y) : page.mouse.click(x, y))
        await hautCarteStable(page)
        hauts.push(Math.round((await consigne.boundingBox()).y))
        // L94 — l'alerte « Calcul de la conception du lead en cours. » part quand le serveur répond, à n'importe quel coin : ici, toujours après le premier.
        if (hauts.length === 1) await page.evaluate(() => { document.querySelector('.cal-coque-alertes').style.display = 'none' })
      })
      await expect(page.locator('#rp9-finish')).toBeEnabled()
      await hautCarteStable(page)
      hauts.push(Math.round((await consigne.boundingBox()).y))
      expect(Math.max(...hauts) - Math.min(...hauts), `haut de la consigne, coin après coin : ${hauts.join(', ')}`).toBeLessThanOrEqual(1)
      expect(await cachee(), 'px de la consigne cachés au dernier coin').toBe(0)
    })

    // Lot 90 (B43) — un dessin neuf : la consigne se lit en entier, panneau du bas replié PUIS déplié (il la couvrait toute).
    for (const mode of auDoigt ? ['guide', 'expert'] : []) {
      test(`dessin neuf (${mode}) : entière, panneau du bas replié ou déplié`, async ({ page }) => {
        test.setTimeout(600_000)
        await carteRefusee(page.context())
        const id = await calepinageVide(page.request, { site: true })
        await allerSansInterruption(page, `/calepinage/${id}${mode === 'expert' ? '?mode=expert' : ''}`)
        await expect.poll(() => page.evaluate(() => Boolean(window.__taqinorRoofBooted)), { timeout: 240_000 }).toBe(true)
        await expect(page.locator('#rp9-etat-vide')).toContainText('Localisez le toit')
        // Ce que l'on voit vraiment : le haut et le bas de la consigne sont l'élément du dessus en ces points.
        const lisible = () => page.evaluate(() => {
          const c = document.querySelector('#rp9-etat-vide')
          const r = c.getBoundingClientRect()
          return [r.top + 6, r.bottom - 6].every((y) => c.contains(document.elementFromPoint(r.left + r.width / 2, y)) || getComputedStyle(c).pointerEvents === 'none')
            && r.top >= document.querySelector('[data-testid="cal-barre-projet"]').getBoundingClientRect().bottom
            && r.bottom <= document.querySelector('.cal-panneau-etape[data-tiroir="1"]:not([hidden])').getBoundingClientRect().top
        })
        const poignee = page.locator('.cal-panneau-etape[data-tiroir="1"] .cal-tiroir-poignee')
        // B57 — la vue suit ce qui change au-dessus de la carte sans que personne ne l'ait touchée (un bandeau qui arrive, puis part).
        const bandeau = (px) => page.evaluate((h) => { document.querySelector('.cal-coque-alertes').style.paddingBottom = h ? `${h}px` : '' }, px)
        await expect.poll(lisible, { message: 'panneau replié' }).toBe(true)
        await bandeau(60)
        await expect.poll(lisible, { message: 'panneau replié, un bandeau de plus' }).toBe(true)
        await poignee.click()
        await expect(poignee).toHaveAttribute('aria-expanded', 'true')
        await expect.poll(lisible, { message: 'panneau déplié' }).toBe(true)
        await bandeau(0)
        await expect.poll(lisible, { message: 'panneau déplié, le bandeau parti' }).toBe(true)
        await poignee.click()
        await expect.poll(lisible, { message: 'panneau replié de nouveau' }).toBe(true)
        if (mode === 'expert') { // au premier coin la consigne passe à trois lignes : la dernière se lit aussi
          await poserCoins(page, (await coinsLibres(page)).slice(0, 1), (x, y) => page.touchscreen.tap(x, y))
          await expect(page.locator('#rp9-etat-vide')).toContainText('pour fermer')
          await expect.poll(lisible, { message: 'premier coin posé' }).toBe(true)
        }
      })
    }
  })
}

// ACAL1813 — le voile « Utilisez deux doigts pour déplacer la carte » (MapLibre) n'apparaît qu'après un glisser d'UN
// doigt sur la carte, jamais au chargement sans geste, et reste BORNÉ à la carte : son z-index (99999) ne doit plus
// passer par-dessus le tiroir ni le bandeau (conteneur du canvas isolé, `roofbuilder.css`).
test.describe('ACAL1813 — voile des deux doigts (téléphone 390×664)', () => {
  test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true })

  test('invisible à 3 s sans geste ; visible au glisser d’un doigt ; borné à la carte', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'le glissé d’un doigt passe par le protocole DevTools (Chromium seulement)')
    test.setTimeout(600_000)
    await carteRefusee(page.context())
    // Le défaut se voyait AVANT la fin du démarrage (opacité 1 à 3 s, la feuille de MapLibre arrivant ~4 s après la
    // carte) : `ouvrirAtelierGestes` attend le démarrage complet, une lecture faite ensuite ne le verrait plus. Le relevé
    // part donc de la naissance du voile, dans la page, à chaque image pendant ses 3 premières secondes.
    await page.addInitScript(() => {
      const releves = (window.__voileDeuxDoigts = [])
      let ne = null
      const lire = () => {
        const el = document.querySelector('#rp9-map .maplibregl-cooperative-gesture-screen')
        if (el && ne == null) ne = performance.now()
        if (el) releves.push({ t: performance.now() - ne, opacite: Number(getComputedStyle(el).opacity) })
        if (ne == null || performance.now() - ne < 3_000) requestAnimationFrame(lire)
      }
      lire()
    })
    const id = await calepinageVide(page.request)
    await ouvrirAtelierGestes(page, id)
    const voile = page.locator('#rp9-map .maplibregl-cooperative-gesture-screen')
    await expect(voile, 'la carte tactile porte le voile des deux doigts').toHaveCount(1)
    await expect.poll(() => page.evaluate(() => window.__voileDeuxDoigts.at(-1)?.t ?? 0), {
      message: 'le voile est relevé pendant ses 3 premières secondes', timeout: 30_000,
    }).toBeGreaterThanOrEqual(3_000)
    const releves = await page.evaluate(() => window.__voileDeuxDoigts)
    const visibles = releves.filter((r) => r.opacite > 0)
    expect(visibles, `chargement sans geste : voile invisible de sa naissance à 3 s (${releves.length} relevés)`).toEqual([])
    await expect(voile, 'chargement sans geste : voile invisible').toHaveCSS('opacity', '0')
    const bornes = await voile.evaluate((el) => {
      const r = el.getBoundingClientRect()
      const carte = document.querySelector('#rp9-map').getBoundingClientRect()
      return {
        dansLaCarte: r.top >= carte.top - 1 && r.bottom <= carte.bottom + 1 && r.left >= carte.left - 1 && r.right <= carte.right + 1,
        isole: getComputedStyle(el.parentElement).isolation,
      }
    })
    expect(bornes.dansLaCarte, 'le voile ne dépasse pas la carte').toBe(true)
    expect(bornes.isole, 'le voile est borné à la carte (conteneur du canvas isolé : sous le tiroir et le bandeau)').toBe('isolate')
    const c = await centreCarte(page)
    await doigts(page, [{ de: { x: c.x, y: c.y + 40 }, vers: { x: c.x, y: c.y - 40 } }], 4)
    await expect.poll(() => voile.evaluate((el) => getComputedStyle(el).opacity), { message: 'un doigt qui glisse sur la carte montre le voile' }).toBe('1')
  })
})

// ACAL1982 — téléphone 390 × 844, étape Panneaux : les pastilles (chiffres, état de la carte), la légende et le lecteur du
// soleil sont posés SUR la carte ; ils ne doivent pas recouvrir la zone utile du toit. Mesure de RECOUVREMENT par
// `boundingBox` des éléments (jamais une lecture de CSS) : la zone utile est la carte moins ce qui la couvre déjà
// (bandeau du haut, tiroir du bas, barre d'outils) ; chaque pièce doit y rester hors de la bande centrale, les pièces ne
// doivent pas se chevaucher, et la bande centrale libre doit garder au moins le tiers de la zone utile (seuil de ce test,
// à recaler sur la première lecture en navigateur : la relecture B2 chiffrait ~105 px sur 480 en jsdom).
test.describe('ACAL1982 — pièces posées sur la carte au téléphone (390×844)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('Panneaux : pastilles et légende ne recouvrent pas la zone utile de la carte', async ({ page }) => {
    test.setTimeout(600_000)
    await carteRefusee(page.context())
    const id = await calepinageVide(page.request, { layout: true })
    await allerSansInterruption(page, '/apps')
    await expect(page.getByRole('heading', { name: 'Mes applications' })).toBeVisible({ timeout: 30_000 })
    await allerSansInterruption(page, `/calepinage/${id}`)
    await expect.poll(() => page.evaluate(() => Boolean(window.__taqinorRoofBooted)), { timeout: 240_000 }).toBe(true)
    await expect(page.getByTestId('cal-rail-etapes')).toBeVisible()
    await expect(page.locator('#rp9-status')).not.toHaveText(/^Chargement/)
    await page.getByTestId('cal-etape-panneaux').click()
    await expect(page.getByTestId('cal-etape-panneaux')).toHaveAttribute('aria-current', 'step')
    await expect(page.getByTestId('cal-carte-soleil')).toBeVisible({ timeout: 60_000 })

    const boite = async (loc) => ((await loc.count()) && (await loc.first().isVisible()) ? loc.first().boundingBox() : null)
    const lire = async () => {
      const carte = await page.locator('#rp9-map').boundingBox()
      expect(carte, 'la carte est affichée').toBeTruthy()
      const pieces = {}
      // Lot 48 (ACAL2114) : la pastille « état de la carte » a sa bande au-dessus de la carte ; hors de la carte (bas ≤ haut de
      // la carte), elle ne la couvre pas et n'est pas une pièce posée SUR la carte.
      const noter = async (nom, loc) => {
        const b = await boite(loc)
        if (b && b.width > 0 && b.height > 0 && b.y + b.height > carte.y + 1) pieces[nom] = b
      }
      await noter('chiffres', page.getByTestId('cal-sur-carte-resume'))
      await noter('état de la carte', page.locator('.cal-coque-statut'))
      await noter('légende', page.locator('[data-testid="cal-carte-soleil"] .cal-pan-legende'))
      await noter('lecteur du soleil', page.locator('[data-testid="cal-carte-soleil"] .cal-pan-lecteur'))
      // Ce qui couvre déjà la carte (hors pièces mesurées) : bandeau du haut, tiroir du bas, barre d'outils.
      const hautB = await boite(page.getByTestId('cal-barre-projet'))
      const tiroir = await boite(page.locator('#rp9-studio-inspecteur[data-tiroir="1"]'))
      const barre = await boite(page.getByTestId('cal-barre-outils-carte'))
      const haut = Math.max(carte.y, hautB ? hautB.y + hautB.height : carte.y)
      const bas = Math.min(carte.y + carte.height, tiroir ? tiroir.y : Infinity, barre ? barre.y : Infinity)
      return { carte, pieces, haut, bas }
    }
    // Les re-cadrages d'entrée d'étape durent jusqu'à ~8 s : on mesure quand les boîtes ne bougent plus.
    let derniere = ''
    let identiques = 0
    let m
    await expect.poll(async () => {
      m = await lire()
      const cette = JSON.stringify(m)
      identiques = cette === derniere ? identiques + 1 : 0
      derniere = cette
      return identiques
    }, { intervals: [500], timeout: 30_000, message: 'les pièces de la carte cessent de bouger' }).toBeGreaterThanOrEqual(3)

    const noms = Object.keys(m.pieces)
    expect(noms.length, 'au moins une pièce posée sur la carte est mesurée (une garde qui ne mesure rien ne prouve rien)').toBeGreaterThanOrEqual(1)
    const utile = m.bas - m.haut
    expect(utile, 'zone utile de la carte (carte moins bandeau, tiroir et barre)').toBeGreaterThan(150)
    const milieu = (m.haut + m.bas) / 2
    const fautes = []
    let finHaut = m.haut
    let debutBas = m.bas
    for (const nom of noms) {
      const b = m.pieces[nom]
      const centre = b.y + b.height / 2
      if (centre < milieu) finHaut = Math.max(finHaut, b.y + b.height)
      else debutBas = Math.min(debutBas, b.y)
      if (b.y + b.height > m.bas + 1 || b.y < m.haut - 1) fautes.push(`« ${nom} » déborde la zone utile (y ${Math.round(b.y)}-${Math.round(b.y + b.height)} pour ${Math.round(m.haut)}-${Math.round(m.bas)})`)
    }
    for (let i = 0; i < noms.length; i += 1) {
      for (let j = i + 1; j < noms.length; j += 1) {
        const a = m.pieces[noms[i]]
        const b = m.pieces[noms[j]]
        const dx = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
        const dy = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
        if (dx > 1 && dy > 1) fautes.push(`« ${noms[i]} » et « ${noms[j]} » se chevauchent (${Math.round(dx)} × ${Math.round(dy)} px)`)
      }
    }
    const libre = debutBas - finHaut
    if (libre < utile / 3) fautes.push(`bande centrale libre de ${Math.round(libre)} px sur ${Math.round(utile)} px de zone utile (moins du tiers) : le toit n'a pas la place`)
    expect(fautes, `pièces posées sur la carte à 390 × 844 (${noms.join(', ')})`).toEqual([])
  })
})

// ACAL2093 — tablette 1180 × 820 (maquette v2 Tablette) : le panneau d'étape flottant porte sur son bord GAUCHE une poignée de
// 28 × 64 px. Un toucher le replie (il ne reste que la poignée, au bord droit de l'écran), un second le rouvre à 344 px ;
// à chaque bascule la carte se recadre sur le toit (l'image de la carte change). Mesures par `boundingBox`.
test.describe('ACAL2093 — poignée du panneau flottant (tablette 1180×820)', () => {
  test.use({ viewport: { width: 1180, height: 820 }, hasTouch: true })

  test('1180 × 820 : poignée 28 × 64 sur le bord gauche, repli puis réouverture, carte recadrée', async ({ page }) => {
    test.setTimeout(600_000)
    await carteRefusee(page.context())
    const id = await calepinageVide(page.request, { layout: true })
    await allerSansInterruption(page, '/apps')
    await expect(page.getByRole('heading', { name: 'Mes applications' })).toBeVisible({ timeout: 30_000 })
    await allerSansInterruption(page, `/calepinage/${id}`)
    await expect.poll(() => page.evaluate(() => Boolean(window.__taqinorRoofBooted)), { timeout: 240_000 }).toBe(true)
    await expect(page.locator('#rp9-status')).not.toHaveText(/^Chargement/)
    await page.getByTestId('cal-etape-panneaux').click()
    await expect(page.getByTestId('cal-etape-panneaux')).toHaveAttribute('aria-current', 'step')

    const panneau = page.locator('#rp9-studio-inspecteur')
    const poignee = panneau.locator('.cal-tiroir-poignee[data-bord="gauche"]')
    const corps = panneau.locator('.cal-panneau-etape-corps')
    const canvas = page.locator('#rp9-map canvas').first()
    const image = async () => (await canvas.screenshot({ animations: 'disabled' })).toString('base64')
    await expect(poignee, 'la poignée du bord gauche est visible à la tablette').toBeVisible()
    await expect(poignee).toHaveAttribute('aria-expanded', 'true')
    const p0 = await panneau.boundingBox()
    const h0 = await poignee.boundingBox()
    expect(Math.round(p0.width), 'panneau flottant de 344 px').toBe(344)
    expect([Math.round(h0.width), Math.round(h0.height)], 'poignée de 28 × 64 px').toEqual([28, 64])
    expect(Math.abs(h0.x + h0.width - p0.x), 'la poignée est collée au bord gauche du panneau').toBeLessThanOrEqual(1)
    const cible = await poignee.evaluate((el) => {
      const zone = getComputedStyle(el, '::after')
      return el.getBoundingClientRect().width - parseFloat(zone.left)
    })
    expect(cible, 'zone de toucher d’au moins 44 px de large').toBeGreaterThanOrEqual(44)

    await attendreCarteImmobile(page)
    let avant = await image()
    await page.touchscreen.tap(h0.x + h0.width / 2, h0.y + h0.height / 2)
    await expect(poignee, 'un toucher replie le panneau').toHaveAttribute('aria-expanded', 'false')
    await expect(corps, 'replié : le corps du panneau n’est plus affiché').toBeHidden()
    const h1 = await poignee.boundingBox()
    expect([Math.round(h1.width), Math.round(h1.height)], 'repliée, la poignée garde 28 × 64 px').toEqual([28, 64])
    expect(Math.round(h1.x + h1.width), 'repliée, la poignée est au bord droit de l’écran').toBe(1180)
    await expect.poll(image, { timeout: 15_000, message: 'la carte se recadre sur le toit au repli' }).not.toBe(avant)

    await attendreCarteImmobile(page)
    avant = await image()
    await poignee.focus()
    await page.keyboard.press('Enter') // le clavier rouvre comme le doigt
    await expect(poignee, 'un second geste rouvre le panneau').toHaveAttribute('aria-expanded', 'true')
    await expect(corps).toBeVisible()
    expect(Math.round((await panneau.boundingBox()).width), 'rouvert : 344 px').toBe(344)
    await expect.poll(image, { timeout: 15_000, message: 'la carte se recadre sur le toit à la réouverture' }).not.toBe(avant)
  })
})

// Lot 64 (coque) — l'en-tête de l'atelier garde sa place sous le bandeau système jaune (TriProblemesBanner.jsx, FIXE, hors flux) et le
// nom du calepinage prend la place libre. Mesure DOM des boîtes aux trois tailles, AVEC le bandeau (tri « jamais tourné ») puis SANS
// (tri d'aujourd'hui) : l'état est forcé par la réponse de `/core/health/ready/`, jamais par la base. Sans bandeau, la coque est
// exactement la fenêtre (rien ne bouge) ; avec, elle commence sous lui et l'en-tête y est placé comme sans bandeau.
const TAILLES_BANDEAU = [
  { cle: '1440x900', largeur: 1440, hauteur: 900, tactile: false },
  { cle: '1180x820', largeur: 1180, hauteur: 820, tactile: true },
  { cle: '390x844', largeur: 390, hauteur: 844, tactile: true },
]
async function mesurerEnTete(page) {
  return page.evaluate(() => {
    const boite = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, bas: r.bottom, droite: r.right, h: r.height } }
    const ban = document.querySelector('[data-testid="bandeau-tri-problemes"]')
    const barre = document.querySelector('.cal-coque .cal-barre-projet')
    const titre = document.querySelector('[data-testid="cal-projet-titre"]')
    const h1 = titre.closest('h1')
    const lignes = getComputedStyle(barre).flexWrap === 'wrap'
    const ecart = parseFloat(getComputedStyle(barre).columnGap) || 0
    // Entre le nom et la pièce visible suivante : chaque pièce non masquée (même d'une largeur nulle) ajoute un écart.
    const frere = [...barre.children].slice([...barre.children].indexOf(h1) + 1).filter((c) => getComputedStyle(c).display !== 'none')
    const suivante = frere.find((c) => c.getBoundingClientRect().width > 0 && !c.classList.contains('cal-barre-espace'))
    const entre = suivante ? frere.indexOf(suivante) + 1 : 0
    const libre = suivante ? suivante.getBoundingClientRect().left - h1.getBoundingClientRect().right - entre * ecart : 0
    return {
      bandeau: ban ? boite(ban) : null, coque: boite(document.querySelector('.rp9-host.cal-coque')), barre: boite(barre),
      titre: { coupe: titre.scrollWidth > titre.clientWidth, libre, lignes }, fenetre: { l: innerWidth, h: innerHeight },
    }
  })
}
for (const taille of TAILLES_BANDEAU) {
  test.describe(`Lot 64 — bandeau système et nom de l'en-tête (${taille.cle})`, () => {
    test.use({ viewport: { width: taille.largeur, height: taille.hauteur }, hasTouch: taille.tactile })
    test(`${taille.cle} : l'en-tête ne passe pas sous le bandeau ; le nom prend la place libre`, async ({ page }) => {
      test.setTimeout(600_000)
      await carteRefusee(page.context())
      const id = await calepinageVide(page.request, { layout: true })
      // Lot 66 (ACAL1346) — cause des 206,6 px contre 260,6 au téléphone : au PREMIER passage le calcul du serveur n'était
      // pas fini, l'en-tête n'avait que « non enregistré : 146 panneaux » ; au second il portait le résumé servi
      // (« 148 panneaux · 106,52 kWc · 1 onduleur… »), une ligne de plus. L'atelier ne relit ce résumé qu'à l'ouverture,
      // à l'enregistrement ou depuis Résultats : le calcul est attendu AVANT la première mesure, même contenu aux deux.
      await expect.poll(async () => {
        const rep = await page.request.get(`${CAL}/calepinages/${id}/resultat/`, T120)
        return rep.ok() ? Number((await rep.json())?.pose?.kwc) > 0 : false
      }, { timeout: 300_000, intervals: [3_000] }).toBe(true)
      const lu = {}
      // Lot 90 (ACAL1346) — le bandeau ne paraît que pour un super-utilisateur ; `seed_demo` n'en crée aucun (demo_admin : is_superuser=False, et il le
      // reste). Comme la date du tri ci-dessous, SEULE la réponse lue par l'écran est réécrite : aucun droit n'est donné au compte, aucun appel de plus.
      await page.route(/\/api\/django\/auth\/me\/$/, (route) => repondreEnModifiant(route, (corps) => { corps.is_superuser = true }))
      for (const etat of ['avec', 'sans']) {
        await page.unroute(/\/core\/health\/ready\//).catch(() => {})
        await page.route(/\/core\/health\/ready\//, (route) => route.fulfill({
          status: 200, contentType: 'application/json',
          body: JSON.stringify({ status: 'ok', dernier_tri_problemes: etat === 'avec' ? null : new Date().toISOString() }),
        }))
        await allerSansInterruption(page, '/apps')
        await expect(page.getByRole('heading', { name: 'Mes applications' })).toBeVisible({ timeout: 30_000 })
        await allerSansInterruption(page, `/calepinage/${id}`)
        await expect.poll(() => page.evaluate(() => Boolean(window.__taqinorRoofBooted)), { timeout: 240_000 }).toBe(true)
        await expect(page.getByTestId('cal-projet-titre')).toBeVisible()
        await expect(page.locator('.cal-coque .cal-barre-projet .cal-projet')).toContainText('kWc') // le résumé servi, lu
        if (etat === 'avec') await expect(page.getByTestId('bandeau-tri-problemes'), 'lu comme super-utilisateur, tri jamais passé : le bandeau paraît').toBeVisible()
        else await expect(page.getByTestId('bandeau-tri-problemes')).toHaveCount(0)
        // La hauteur du bandeau est publiée à l'effet, la mise en page suit : deux lectures de suite identiques.
        let precedente = null
        await expect.poll(async () => {
          const avant = precedente
          precedente = JSON.stringify(lu[etat] = await mesurerEnTete(page))
          return precedente === avant
        }, { timeout: 15_000, intervals: [300] }).toBe(true)
      }
      const { avec, sans } = lu
      expect(sans.coque, 'sans bandeau : la coque est exactement la fenêtre').toMatchObject({ x: 0, y: 0, droite: taille.largeur, bas: taille.hauteur })
      expect(avec.bandeau.h, 'le bandeau a une hauteur').toBeGreaterThan(10)
      expect(avec.coque.y, 'la coque commence sous le bandeau').toBeCloseTo(avec.bandeau.bas, 1)
      expect(avec.coque.bas, 'et finit au bas de la fenêtre').toBeCloseTo(taille.hauteur, 1)
      expect(avec.barre.y, 'aucun recouvrement : l\u2019en-tête commence sous le bandeau').toBeGreaterThanOrEqual(avec.bandeau.bas - 0.5)
      expect(avec.barre.y - avec.coque.y, 'l\u2019en-tête est placé dans la coque comme sans bandeau').toBeCloseTo(sans.barre.y - sans.coque.y, 1)
      expect(avec.barre.h).toBeCloseTo(sans.barre.h, 1)
      for (const [etat, m] of Object.entries(lu)) {
        if (m.titre.lignes) continue // téléphone : l'en-tête passe à la ligne, le nom a sa propre rangée
        expect(m.titre.coupe && m.titre.libre > 1, `${etat} : le nom n'est coupé que s'il manque de place (${Math.round(m.titre.libre)} px libres)`).toBe(false)
      }
    })
  })
}

// Lot 90 (ACAL1346) — « ResizeObserver loop completed with undelivered notifications » (WebKit, nuit du 26/12, geste « − ») ne dit pas QUI
// boucle. Chaque observateur est nommé par sa ligne de création et ses cibles ; les six derniers rappels avant l'erreur sont gardés et cités par
// l'échec. L'erreur reste un échec : rien n'est filtré.
function nommerObservateurs() {
  const Natif = window.ResizeObserver
  const rappels = []
  window.__boucleRO = []
  window.ResizeObserver = class extends Natif {
    constructor(rappel) {
      const ou = (new Error().stack || '').split('\n').filter((l) => /assets|src\//.test(l)).slice(0, 2).join(' < ')
      super((entrees, obs) => {
        rappels.push(`${entrees.map((e) => e.target.id || e.target.getAttribute('class') || e.target.tagName).join(', ')} [${ou}]`)
        if (rappels.length > 6) rappels.shift()
        rappel(entrees, obs)
      })
    }
  }
  window.addEventListener('error', (e) => { if (/ResizeObserver/.test(e.message)) window.__boucleRO.push([...rappels]) })
}

// WebKit réel (iPhone 13) : les gestes à un point (tap, « + » / « − », plein écran). Ignoré, en le disant, quand
// le navigateur WebKit n'est pas installé (aucune installation n'est tentée) ; les gestes à deux doigts restent
// jouables seulement sous Chromium (protocole DevTools).
test('ACAL988 — WebKit iPhone 13 : tap coin, « + » / « − », plein écran', async ({ playwright, browserName }, testInfo) => {
  test.skip(browserName !== 'chromium', 'la ligne Chromium lance WebKit elle-même')
  test.setTimeout(900_000)
  let navigateur = null
  try { navigateur = await playwright.webkit.launch() } catch { navigateur = null }
  test.skip(!navigateur, 'navigateur WebKit non installé pour Playwright : gestes WebKit non jouables ici')
  const WEBKIT = 'WebKit iPhone 13'
  const contexte = await navigateur.newContext({
    ...playwright.devices['iPhone 13'], baseURL: testInfo.project.use.baseURL, storageState: testInfo.project.use.storageState,
  })
  try {
    const page = await contexte.newPage()
    await carteRefusee(contexte)
    await contexte.addInitScript(nommerObservateurs)
    const taper = (x, y) => page.touchscreen.tap(x, y)
    // ACAL1346 (lot 70) — carte centrée sur le site du lead : sans lui elle s'ouvre au niveau du pays, trois taps à 120 px
    // y tracent ~35 000 km² et le serveur refuse le pan (ACAL2167, plus de 10 hectares) : c'était le 400 relevé sous WebKit.
    const base = await mesurerApres(page, taper, null, { site: true })
    expect(base.echelle, `geste « clic coin » (${WEBKIT}) : trois taps posent trois coins`).toBeGreaterThan(0)
    expect(base.erreurs, `geste « clic coin » (${WEBKIT}) : aucun pageerror (observateurs en boucle : ${JSON.stringify(await page.evaluate(() => window.__boucleRO))})`).toEqual([])
    await gestePleinEcran(page, WEBKIT, (b) => b.tap())
    for (const [sens, classe, plusPetit] of [['+', 'maplibregl-ctrl-zoom-in', true], ['−', 'maplibregl-ctrl-zoom-out', false]]) {
      const v = await mesurerApres(page, taper, async () => {
        const cible = await centreRecoitLeClic(page, classe)
        expect(cible.recu, `geste « ${sens} » (${WEBKIT}) : le centre du bouton reçoit le tap (reçu par ${cible.sous})`).toBe(true)
        const avantGeste = (await page.locator('#rp9-map canvas').first().screenshot({ animations: 'disabled' })).toString('base64')
        await page.locator(`.${classe}`).tap()
        await attendreCarteImmobile(page, avantGeste)
      }, { site: true })
      const ok = plusPetit ? v.echelle < base.echelle * 0.9 : v.echelle > base.echelle * 1.1
      expect(ok, `geste « ${sens} » (${WEBKIT}) : le zoom change dans le bon sens (${base.echelle} -> ${v.echelle})`).toBe(true)
      const boucles = await page.evaluate(() => window.__boucleRO)
      expect(v.erreurs, `geste « ${sens} » (${WEBKIT}) : aucun pageerror (observateurs en boucle : ${JSON.stringify(boucles)})`).toEqual([])
    }
  } finally {
    await contexte.close()
    await navigateur.close()
  }
})

// Téléphone (lot téléphone, TEL-*) : mesures réelles que jsdom ne sait pas faire.
async function ouvrirAuTelephone(page) {
  await carteRefusee(page.context())
  const id = await calepinageVide(page.request, { layout: true, site: true })
  await page.goto(`/calepinage/${id}`)
  await expect(page.getByTestId('cal-rail-etapes')).toBeVisible({ timeout: 240_000 })
}
const boite = (page, selecteur) => page.locator(selecteur).first().boundingBox()

test.describe('TEL-COUCHE — téléphone couché 844×390', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })
  test('le corps de la feuille de réglages a au moins la moitié de l’écran et la carte reste visible', async ({ page }) => {
    test.setTimeout(600_000)
    await ouvrirAuTelephone(page)
    for (const etape of ['cal-etape-toit', 'cal-etape-panneaux']) {
      await page.getByTestId(etape).click()
      await expect.poll(async () => (await boite(page, '.cal-coque .cal-panneau-etape-corps'))?.height ?? 0).toBeGreaterThanOrEqual(195)
      expect((await boite(page, '.cal-coque .cal-coque-centre')).width, 'la carte reste visible').toBeGreaterThanOrEqual(300)
    }
  })
})

test.describe('TEL-FACTURE — facture manquante au téléphone 390×844', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('la raison passe sous les chiffres, rien ne déborde de l’écran', async ({ page }) => {
    test.setTimeout(600_000)
    await page.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
      const reelle = await route.fetch()
      const corps = await reelle.json()
      corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-tel', mapboxToken: null }
      const c = corps.chiffrage
      c.recalcul_en_cours = false
      c.production_annuelle_kwh = { valeur: null, unite: 'kWh/an', source: null, etat: 'indisponible' }
      c.omissions = [{ grandeur: 'production_annuelle_kwh', motif: 'renseignez la facture' }]
      await route.fulfill({ response: reelle, json: corps })
    })
    await ouvrirAuTelephone(page)
    await page.getByTestId('cal-etape-panneaux').click()
    const phrase = page.locator('.cal-tiroir-phrase')
    await expect(phrase).toContainText('renseignez la facture')
    const b = await phrase.boundingBox()
    expect(b.x).toBeGreaterThanOrEqual(0)
    expect(b.x + b.width).toBeLessThanOrEqual(390.5)
    expect(b.y, 'la raison est sous les chiffres').toBeGreaterThan((await boite(page, '.cal-tiroir-resume')).y + 8)
  })
})

test.describe('TEL-ENTETE — en-tête compact au téléphone 390×844', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('bandeau du projet et alertes tiennent dans le haut de l’écran, aucune phrase coupée', async ({ page }) => {
    test.setTimeout(600_000)
    await ouvrirAuTelephone(page)
    expect((await boite(page, '.cal-coque .cal-barre-projet')).height).toBeLessThanOrEqual(110)
    const bande = page.locator('.cal-coque .cal-coque-alertes')
    if (await bande.isVisible()) {
      const b = await bande.boundingBox()
      expect(b.y + b.height, 'fin de la bande des alertes').toBeLessThanOrEqual(200)
      const coupees = await bande.locator('p:not(.sr-only)').evaluateAll((ps) => ps.filter((p) => p.scrollWidth > p.clientWidth + 1 || p.scrollHeight > p.clientHeight + 1).length)
      expect(coupees).toBe(0)
    }
  })
})

for (const [largeur, hauteur] of [[390, 844], [844, 390]]) {
  test.describe(`TEL-ANNULER — Annuler et Rétablir sans balayer (${largeur}×${hauteur})`, () => {
    test.use({ viewport: { width: largeur, height: hauteur }, hasTouch: true, isMobile: true })
    test('les deux boutons de l’étape Panneaux sont dans l’écran et sous le doigt', async ({ page }) => {
      test.setTimeout(600_000)
      await ouvrirAuTelephone(page)
      await page.getByTestId('cal-etape-panneaux').click()
      const barre = page.getByRole('toolbar', { name: 'Historique de la pose' })
      for (const name of ['Annuler', 'Rétablir']) {
        const bouton = barre.getByRole('button', { name })
        await expect(bouton).toBeInViewport({ ratio: 1 })
        expect(await bouton.evaluate((b) => {
          const r = b.getBoundingClientRect()
          return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
        }), `${name} n’est recouvert par rien`).toBe(true)
      }
    })
  })
}

test.describe('TEL-44 — au téléphone, les liens et le « ? » des résultats font 44 px', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('chaque lien de liste, chaque « ? » et le lien de la fiche du lead ont une cible de 44 px', async ({ page }) => {
    test.setTimeout(600_000)
    await ouvrirAuTelephone(page)
    await page.getByTestId('cal-etape-resultats').click()
    const cibles = page.locator('.cal-coque li a.underline, .cal-coque li button[aria-label^="Pourquoi"]').filter({ visible: true })
    for (const cible of await cibles.all()) {
      await cible.scrollIntoViewIfNeeded()
      expect((await cible.boundingBox()).height, await cible.textContent()).toBeGreaterThanOrEqual(43.5)
    }
  })
})
