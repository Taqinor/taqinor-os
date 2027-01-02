// ACAL423 — l'atelier de calepinage (`.rp9-host`) doit rester utilisable au téléphone
// (390 × 844) : aucun défilement horizontal de la page, aucune cible tactile (bouton ou
// puce visible) sous 44 px de haut. Même méthode que `mobile.spec.js` (VNT81) :
// `scrollWidth - innerWidth`. La carte peut être absente (ERR121, aucune clé MapTiler) :
// `#rp9-map` reste un conteneur, la mesure porte sur le DOM du builder.
import { expect, devices } from '@playwright/test'
import { testSessionFraiche as test, gotoLeads, createLead, uniq, poserToitParApi, repondreEnModifiant, API_DJANGO, lireJson, telephoneMobileUnique } from './helpers'

// ACAL482 — appareil WebKit réel (iPhone 13) pour TOUT le fichier : la surcharge `test.use`
// fait lancer WebKit même sous le projet `chromium` (qui garde son `storageState`).
test.use({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 } })

// Rend l'écart de largeur ET les éléments qui dépassent (diagnostic lisible dans l'échec).
const sansDebordement = (page) =>
  page.evaluate(() => {
    const de = document.documentElement
    const ecart = de.scrollWidth - window.innerWidth
    if (ecart > 0) {
      const noms = [...document.querySelectorAll('body *')]
        .filter((n) => n.getBoundingClientRect().right > window.innerWidth + 0.5)
        .slice(0, 6).map((n) => `${n.tagName}#${n.id}.${String(n.className).slice(0, 50)} r=${n.getBoundingClientRect().right}`)
      console.log(`DEBORDEMENT sw=${de.scrollWidth} iw=${window.innerWidth} bodysw=${document.body.scrollWidth} ${noms.join(' | ')}`)
    }
    return ecart
  })

// Le runner n'a pas de clé MapTiler : sans elle l'atelier dit « Carte indisponible » (alerte en tête du bandeau) et la
// carte n'existe pas. Les cas qui mesurent la CARTE la rendent disponible avec une clé factice ; le fournisseur refuse
// les tuiles (fond neutre), comme `calepinage-mesures-ecran.spec.js::carteRefusee`. `modifier` ajuste la même réponse.
async function carteFactice(page, modifier = (corps) => corps) {
  await page.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    await repondreEnModifiant(route, (corps) => {
      corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-acal1807', mapboxToken: null }
      return modifier(corps)
    })
  })
  await page.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({
    status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}',
  }))
}

// Capteurs du téléphone SIMULÉS (même mécanisme que `calepinage-horizon-telephone.spec.js`) : la permission est
// accordée ; `window.__viser(cap)` émet une orientation (téléphone debout, cap iOS `webkitCompassHeading`).
const simulerBoussole = (page) => page.addInitScript(() => {
  window.DeviceOrientationEvent = class extends Event {
    static requestPermission() { return Promise.resolve('granted') }
  }
  window.__viser = (cap) => {
    const evt = new Event('deviceorientation')
    Object.assign(evt, { webkitCompassHeading: cap, beta: 90, gamma: 0, alpha: 0 })
    window.dispatchEvent(evt)
  }
})

test('ACAL482 : le navigateur joué est bien WebKit', async ({ browserName }) => {
  expect(browserName, 'la surcharge d’appareil n’a pas lancé WebKit').toBe('webkit')
})

test.beforeEach(({ page }) => { page.on('console', (m) => { if (m.text().startsWith('DEBORDEMENT')) console.log(m.text()) }) })

test('ACAL482 : liste, fiche et onglet releve à 390 px — sans défilement horizontal', async ({ page }) => {
  const erreurs = []
  page.on('pageerror', (err) => erreurs.push(err))
  // Lot 97 (fiche L96H-ACAL1312) — le lead se crée par l'API. Créé par la page Leads, le cas attendait ensuite le repos
  // du réseau de cette page, qui lit TOUS les leads par pages de 50 : sur une base chargée il s'arrêtait là (trois fois),
  // avant toute vérification d'écran. Ce cas mesure la liste, la fiche et le relevé du calepinage, pas la page Leads.
  const nomLead = uniq('Tel ACAL482')
  await lireJson(await page.request.post(`${API_DJANGO}/crm/leads/`, {
    timeout: 120_000,
    data: { nom: nomLead, ville: 'Casablanca', telephone: telephoneMobileUnique(), type_installation: 'residentiel', facture_hiver: '700' },
  }), 'lead')

  // WebKit rejette les requêtes encore en vol quand on QUITTE une page (« … due to access control checks ») : chaque
  // écran finit ses lectures avant d'être quitté, pour que `pageerror` ne compte que les vraies erreurs de l'écran.
  await page.goto('/calepinage')
  await expect(page.getByRole('heading', { name: 'Calepinages' })).toBeVisible()
  expect(await sansDebordement(page), 'liste : défilement horizontal (px)').toBeLessThanOrEqual(0)

  await page.waitForLoadState('networkidle')
  await page.goto('/calepinage/nouveau')
  await expect(page.getByRole('heading', { name: 'Nouveau calepinage' })).toBeVisible()
  await page.getByRole('tab', { name: 'Lead' }).click()
  await page.locator('#cal-nouveau-lead').getByRole('combobox').click()
  await page.getByRole('searchbox').fill(nomLead)
  await page.getByRole('option', { name: new RegExp(nomLead) }).first().click()
  await page.locator('#cal-nouveau-nom').fill(uniq('Tel ACAL482 Toiture'))
  const modulesLus = page.waitForResponse((r) => /\/calepinages\/\d+\/modules-disponibles\//.test(r.url()))
  await page.getByRole('button', { name: 'Créer le calepinage' }).click()
  await expect(page).toHaveURL(/\/calepinage\/\d+/)
  await expect(page.getByTestId('cal-rail-etapes')).toBeVisible()
  expect(await sansDebordement(page), 'fiche : défilement horizontal (px)').toBeLessThanOrEqual(0)
  // La fiche lit son catalogue de modules APRÈS le premier repos du réseau (run 50557589151 : seule lecture coupée) :
  // on attend cette réponse, puis le repos, avant de quitter la fiche.
  await modulesLus
  await page.waitForLoadState('networkidle')

  const url = new URL(page.url())
  url.searchParams.set('onglet', 'releve')
  url.searchParams.set('mode', 'expert') // Coque (22/11) : le rail d'onglets est celui du mode expert
  await page.goto(url.toString())
  await page.getByTestId('cal-onglet-releve').click()
  const panneau = page.getByTestId('cal-onglet-panneau')
  await expect(panneau).toBeVisible()
  expect(await sansDebordement(page), 'releve : défilement horizontal (px)').toBeLessThanOrEqual(0)
  const larges = await panneau.evaluate((el) =>
    [...el.querySelectorAll('*')]
      .filter((n) => n.getBoundingClientRect().right > window.innerWidth + 1)
      .map((n) => `${n.tagName}.${n.className}`.slice(0, 80)))
  expect(larges, 'contrôles du panneau dépassant 390 px').toEqual([])
  expect(erreurs, 'erreurs de page').toEqual([])
})

test('ACAL423 : atelier à 390 px — pas de défilement horizontal, cibles ≥ 44 px', async ({ page }) => {
  await gotoLeads(page)
  const name = await createLead(page, { nom: uniq('Atelier tel ACAL423'), facture: 650, ville: 'Casablanca' })
  const res = await page.request.get(`/api/django/crm/leads/?search=${encodeURIComponent(name)}&page_size=1`)
  expect(res.ok(), `GET /crm/leads/?search= (${res.status()})`).toBeTruthy()
  const body = await res.json()
  const rows = Array.isArray(body) ? body : body.results
  expect(rows?.length, `lead "${name}" introuvable via l'API`).toBeGreaterThan(0)

  await page.goto(`/devis-design/${rows[0].id}`)
  await expect(page.locator('.rp9-host').first()).toBeVisible({ timeout: 20_000 })

  const debordement = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
  expect(debordement, 'défilement horizontal de la page (px)').toBeLessThanOrEqual(0)

  const petites = await page.evaluate(() => {
    const out = []
    for (const el of document.querySelectorAll('.rp9-host button, .rp9-host .rp9-chip')) {
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) continue // non visible
      if (r.height < 44) out.push(`${el.id || el.className || el.tagName} (${Math.round(r.height)} px)`)
    }
    return out
  })
  expect(petites, 'boutons et puces de moins de 44 px de haut').toEqual([])
})

// ACAL1745 — le bandeau « GPS du lead corrigé » tient à 390 px : le texte passe à la ligne, les boutons s'empilent
// (≥ 44 px de haut), aucun ne se chevauche ni ne sort de l'écran. La dérive est posée sur la réponse de
// `design-context` (le cas réel demande un GPS corrigé après le tracé) ; la mise en page, elle, est la vraie.
test('ACAL1745 : le bandeau « GPS du lead corrigé » tient en 390 px, boutons empilés et ≥ 44 px', async ({ page }) => {
  await gotoLeads(page)
  const name = await createLead(page, { nom: uniq('Atelier tel ACAL1745'), facture: 650, ville: 'Casablanca' })
  const res = await page.request.get(`/api/django/crm/leads/?search=${encodeURIComponent(name)}&page_size=1`)
  expect(res.ok(), `GET /crm/leads/?search= (${res.status()})`).toBeTruthy()
  const body = await res.json()
  const lead = (Array.isArray(body) ? body : body.results)[0]
  // Le cas réel : un lead QUI A un GPS, corrigé après le tracé. Sans GPS, l'atelier dit d'abord « Site non localisé » et la
  // dérive (un GPS corrigé sur un lead sans GPS) est un état impossible.
  const gps = await page.request.patch(`/api/django/crm/leads/${lead.id}/`, { data: { gps_lat: '33.573100', gps_lng: '-7.589800' } })
  expect(gps.ok(), `PATCH lead GPS (${gps.status()})`).toBeTruthy()
  const cree = await page.request.post('/api/django/calepinage/calepinages/', { data: { lead: lead.id, titre: uniq('Tel ACAL1745') } })
  expect(cree.ok(), `POST calepinages (${cree.status()})`).toBeTruthy()
  const cal = await cree.json()

  await carteFactice(page, (corps) => ({ ...corps, geometrie: { ...(corps.geometrie || {}), derive: { etat: 'a_decider' } } }))
  await page.goto(`/calepinage/${cal.id}`)
  const recentrer = page.getByTestId('acal-derive-recentrer')
  const garder = page.getByTestId('acal-derive-garder')
  await expect(recentrer).toBeVisible({ timeout: 20_000 })
  await expect(garder).toBeVisible()

  const boites = await Promise.all([recentrer, garder, page.locator('.cal-coque-alertes-plus')].map((l) => l.boundingBox()))
  for (const b of boites) {
    expect(b, 'un bouton du bandeau est introuvable').not.toBeNull()
    expect(b.height, 'bouton du bandeau de moins de 44 px').toBeGreaterThanOrEqual(43.5)
    expect(b.x, 'bouton hors de l’écran (gauche)').toBeGreaterThanOrEqual(-0.5)
    expect(b.x + b.width, 'bouton hors de l’écran (droite)').toBeLessThanOrEqual(390.5)
  }
  const [r, g, plus] = boites
  const chevauche = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
  expect(chevauche(r, g), '« Recentrer » et « Garder » se chevauchent').toBe(false)
  expect(chevauche(r, plus), '« Recentrer » et « En savoir plus » se chevauchent').toBe(false)
  expect(chevauche(g, plus), '« Garder » et « En savoir plus » se chevauchent').toBe(false)
  expect(await sansDebordement(page), 'défilement horizontal (px)').toBeLessThanOrEqual(0)
})

// Un calepinage neuf rattaché à un lead créé pour le cas (les tests de ce fichier partent tous de là).
async function calepinageDeTest(page, prefixe) {
  await gotoLeads(page)
  const name = await createLead(page, { nom: uniq(prefixe), facture: 650, ville: 'Casablanca' })
  const res = await page.request.get(`/api/django/crm/leads/?search=${encodeURIComponent(name)}&page_size=1`)
  expect(res.ok(), `GET /crm/leads/?search= (${res.status()})`).toBeTruthy()
  const body = await res.json()
  const lead = (Array.isArray(body) ? body : body.results)[0]
  const cree = await page.request.post('/api/django/calepinage/calepinages/', { data: { lead: lead.id, titre: uniq(prefixe) } })
  expect(cree.ok(), `POST calepinages (${cree.status()})`).toBeTruthy()
  return cree.json()
}

// ACAL1807 — au téléphone, le toit d'abord : à 390 × 664 le tiroir s'ouvre RÉDUIT et la carte visible (du haut de la
// carte au haut du tiroir) mesure au moins 45 % de la hauteur ; au centre de cette zone, aucune pièce flottante.
test('ACAL1807 : carte visible ≥ 45 % de la hauteur à 390 × 664, tiroir réduit, aucune pièce au centre du toit', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 })
  await carteFactice(page)
  const cal = await calepinageDeTest(page, 'Atelier tel ACAL1807')
  // Lot 69 (toit-vide) : sans toit tracé, la garde « aucun toit tracé » fermerait l'étape Panneaux (outil démarré sur la carte factice).
  await poserToitParApi(page.request, cal.id)
  await page.goto(`/calepinage/${cal.id}`)
  const tiroir = page.getByTestId('cal-panneau-etape')
  await expect(tiroir).toHaveAttribute('data-deplie', '0', { timeout: 20_000 })
  for (const etape of ['cal-etape-toit', 'cal-etape-panneaux']) {
    await page.getByTestId(etape).click()
    await expect(tiroir).toHaveAttribute('data-deplie', '0')
    // L'étape arrive en plusieurs temps (chiffres sur la poignée, placement, cadrage) : la mesure n'est prise qu'une fois
    // trois lectures de suite identiques, jamais juste après le toucher.
    await expect(page.locator(`.cal-coque[data-etape="${etape.slice('cal-etape-'.length)}"][data-pl="1"]`)).toBeVisible()
    if (etape === 'cal-etape-panneaux') await expect(page.getByTestId('cal-tiroir-resume')).toContainText('panneau', { timeout: 20_000 })
    const mesurer = () => page.evaluate(() => {
      const carte = document.getElementById('rp9-map').getBoundingClientRect()
      const t = document.querySelector('[data-testid="cal-panneau-etape"]').getBoundingClientRect()
      const el = document.elementFromPoint(carte.x + carte.width / 2, carte.y + (t.top - carte.y) / 2)
      // ACAL1807 : surface NON RECOUVERTE — une rangée de la carte compte si au moins 80 % de sa largeur montre la carte elle-même
      // (ni la bande du soleil, ni la barre d'outils, ni un autre calque posé dessus ; les boutons de zoom de MapLibre, collés au
      // bord droit, restent dans les 20 %). Le seul rectangle de la carte restait vert quand la bande du soleil la couvrait.
      let libre = 0
      for (let y = Math.ceil(carte.y); y < t.top; y += 2) {
        let sur = 0; let n = 0
        for (let x = 5; x < carte.right; x += 10) {
          n += 1
          const e = document.elementFromPoint(x, y)
          if (e && e.closest('#rp9-map') && !e.closest('.maplibregl-control-container')) sur += 1
        }
        if (sur / n >= 0.8) libre += 2
      }
      return { visible: t.top - carte.y, libre, hautTiroir: t.height, centreDansCarte: !!el && !!el.closest('#rp9-map, .rp9-map-wrap') }
    })
    let m
    let lu = ''
    let identiques = 0
    await expect.poll(async () => {
      m = await mesurer()
      identiques = JSON.stringify(m) === lu ? identiques + 1 : 0
      lu = JSON.stringify(m)
      return identiques
    }, { message: `${etape} : la mise en page se stabilise`, intervals: [1000], timeout: 20_000 }).toBeGreaterThanOrEqual(2)
    expect(m.visible, `${etape} : carte visible (px)`).toBeGreaterThanOrEqual(0.45 * 664 - 1)
    // Étape Panneaux seulement : au Toit la barre d'outils Plan/3D est un geste de l'étape, posé sur la carte.
    if (etape === 'cal-etape-panneaux') expect(m.libre, `${etape} : carte NON recouverte (px, bande du soleil comprise)`).toBeGreaterThanOrEqual(0.45 * 664 - 1)
    expect(m.hautTiroir, `${etape} : tiroir réduit (px)`).toBeLessThanOrEqual(110)
    expect(m.centreDansCarte, `${etape} : une pièce couvre le centre du toit`).toBe(true)
  }
  await page.getByRole('button', { name: 'Agrandir ou réduire le panneau du bas' }).click()
  await expect(tiroir).toHaveAttribute('data-deplie', '1')
  // Rien n'est perdu pour autant : la carte dégagée ne vaut que si les chiffres et leur « ? » (ACAL1728, ACAL876) se lisent dans
  // le tiroir ouvert. La page est restée à l'étape Panneaux.
  const puce = tiroir.getByTestId('cal-sur-carte-resume')
  await expect(puce).toBeInViewport()
  await expect(puce.getByText('De la consommation')).toBeInViewport()
  const pourquoi = puce.getByRole('button', { name: 'Pourquoi ce chiffre ?' })
  await expect(pourquoi.first()).toBeInViewport()
  await pourquoi.first().tap()
  await expect(page.getByRole('dialog').first()).toBeInViewport()
})

// ACAL1809 — « Relevé » est dans le bandeau, visible dans le premier écran (390 × 844), ≥ 44 × 44, et ouvre le relevé.
test('ACAL1809 : « Relevé » dans le bandeau, 44 × 44 dans le premier écran, un toucher ouvre le relevé', async ({ page }) => {
  const cal = await calepinageDeTest(page, 'Atelier tel ACAL1809')
  await page.goto(`/calepinage/${cal.id}`)
  const entree = page.getByTestId('cal-barre-releve')
  await expect(entree).toBeVisible({ timeout: 20_000 })
  const b = await entree.boundingBox()
  expect(b.width, 'largeur de l’entrée Relevé').toBeGreaterThanOrEqual(43.5)
  expect(b.height, 'hauteur de l’entrée Relevé').toBeGreaterThanOrEqual(43.5)
  expect(b.y + b.height, 'dans le premier écran').toBeLessThanOrEqual(844)
  await entree.tap()
  await expect(page).toHaveURL(new RegExp(`/calepinage/${cal.id}/releve$`))
})

// ACAL1812 — « Terminer le relevé » répond EN VUE : le refus (boussole lue sans précision) pose le focus sur le champ
// fautif et s'écrit dans une bannière entièrement au-dessus de la barre du bas ; la réserve « aucun pan » idem.
// ACAL1814 (après ACAL1812) : une orientation TAPÉE est une saisie à la main, sans précision exigée ; seule une LECTURE de
// la boussole exige sa précision. Le refus se joue donc avec la boussole (capteurs simulés), la réserve avec la saisie.
test('ACAL1812 : la réponse de « Terminer le relevé » est visible, au-dessus de la barre fixe du bas', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 })
  await simulerBoussole(page)
  const cal = await calepinageDeTest(page, 'Atelier tel ACAL1812')
  await page.goto(`/calepinage/${cal.id}/releve`)
  const message = page.getByTestId('releve-message')
  const dessus = async () => page.evaluate(() => {
    const m = document.querySelector('[data-testid="releve-message"]').getBoundingClientRect()
    const p = document.querySelector('.cal-tel-pied').getBoundingClientRect()
    return { basMessage: m.bottom, hautPied: p.top }
  })
  // Aucune lecture du capteur (aucun événement émis) : l'écran propose la saisie à la main, qu'on tape.
  await page.getByTestId('releve-orientation-bouton').tap()
  await page.getByTestId('releve-azimut-main').fill('160')
  await page.getByTestId('releve-longueur').fill('12,4')
  await page.getByTestId('releve-largeur').fill('8,6')
  await page.getByTestId('releve-terminer').tap()
  // Le calepinage de test n'a AUCUN pan : le relevé est enregistré mais l'orientation tapée ne l'est pas ; l'écran RESTE
  // ouvert et le dit (ACAL1319 : on ne quitte pas l'écran sur une réserve). Ce message-là reste en vue, au-dessus de la barre.
  await expect(message).toHaveText(/Relevé (enregistré|corrigé)\..*aucun pan dessiné/)
  await expect(page).toHaveURL(new RegExp(`/calepinage/${cal.id}/releve$`))
  let m = await dessus()
  expect(m.basMessage, 'la réserve « aucun pan dessiné » est sous la barre du bas').toBeLessThanOrEqual(m.hautPied + 0.5)

  // La boussole LIT une orientation : sa précision est exigée. « Terminer » sans précision est refusé, le champ fautif
  // est ramené et focalisé, le refus est en vue.
  await page.evaluate(() => window.__viser(160))
  await page.getByTestId('releve-orientation-bouton').tap()
  const precision = page.locator('#releve-precision')
  await expect(precision, 'la lecture de la boussole demande sa précision').toBeVisible()
  await page.getByTestId('releve-terminer').tap()
  await expect(message).toBeVisible()
  await expect(precision).toBeFocused()
  m = await dessus()
  expect(m.basMessage, 'le refus est sous la barre du bas').toBeLessThanOrEqual(m.hautPied + 0.5)
  await expect(page).toHaveURL(new RegExp(`/calepinage/${cal.id}/releve$`))

  // ACAL1319 / D-ACAL-68 — précision donnée, rien ne reste à dire : « Terminer » enregistre puis revient à la fiche.
  await page.getByTestId('releve-precision').fill('10')
  await page.getByTestId('releve-terminer').tap()
  await expect(page).toHaveURL(new RegExp(`/calepinage/${cal.id}$`))
})

// ACAL1811 — « Voir en 3D » du relevé ouvre « Montrer au client » ; « Retour au relevé » ramène au relevé.
test('ACAL1811 : « Voir en 3D » du relevé mène à la vue client, « Retour au relevé » revient', async ({ page }) => {
  const cal = await calepinageDeTest(page, 'Atelier tel ACAL1811')
  await page.goto(`/calepinage/${cal.id}/releve`)
  await page.getByTestId('releve-voir-3d').tap()
  await expect(page).toHaveURL(new RegExp(`/calepinage/${cal.id}/client$`))
  await page.getByTestId('client-retour-releve').tap()
  await expect(page).toHaveURL(new RegExp(`/calepinage/${cal.id}/releve$`))
})

// ACAL1810 — un relevé terminé HORS LIGNE est gardé sur le téléphone et part SEUL au retour du réseau (même file que
// les photos) : `GET releve/` le rend quelques secondes après, sans aucun geste, et l'écran dit « Relevé envoyé. ».
test('ACAL1810 : relevé terminé hors ligne, envoyé seul au retour du réseau', async ({ page, context }) => {
  const cal = await calepinageDeTest(page, 'Atelier tel ACAL1810')
  await page.goto(`/calepinage/${cal.id}/releve`)
  await page.getByTestId('releve-longueur').fill('12,4')
  await page.getByTestId('releve-largeur').fill('8,6')
  await context.setOffline(true)
  await page.getByTestId('releve-terminer').tap()
  await expect(page.getByTestId('releve-message')).toHaveText('Relevé gardé sur cet appareil : il partira au retour du réseau.')
  await context.setOffline(false)
  await expect(page.getByTestId('releve-message')).toHaveText('Relevé envoyé.', { timeout: 15_000 })
  await expect(async () => {
    const res = await page.request.get(`/api/django/calepinage/calepinages/${cal.id}/releve/`)
    expect(res.ok()).toBeTruthy()
    expect((await res.json()).releves.length, 'relevés servis').toBe(1)
  }).toPass({ timeout: 15_000 })
})
