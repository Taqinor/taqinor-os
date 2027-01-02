// ACAL402 — disposition « studio » de l'atelier de calepinage. Coque v2 (ACAL1801, maquettes du 23/11) : l'atelier
// est PLEIN ÉCRAN (ni barre latérale ni en-tête de l'ERP) ; au bureau la CARTE couvre toute la fenêtre et le bandeau
// (16,16 · 56 px), le rail (76 px ; 68 px en pictogrammes sur tablette) et le panneau d'étape (384 px ; 344 px sur
// tablette, à 16 px du bord) flottent dessus ; le corps du panneau défile seul ; au téléphone (< 640 px) seulement le
// panneau devient le TIROIR du bas (ACAL1835, maquette v2 Tablette). Hooks : `#rp9-studio-scene` / `#rp9-studio-inspecteur`
// (contrat DOM `rp9-*`), `cal-coque`, `cal-barre-projet`, `cal-rail-etapes`.
import { expect } from '@playwright/test'
import { testSessionFraiche as test, uniq, API_DJANGO, lireJson, telephoneMobileUnique, poserToitParApi, repondreEnModifiant } from './helpers'

async function ouvrirAtelier(page) {
  // ACAL1286 (lot 96) — le lead se crée par l'API, comme dans `calepinage_tactile` (L94) : la fenêtre « Nouveau lead » n'est pas ce
  // que ces cas prouvent, et elle ne se ferme qu'à la réponse du serveur. Cause établie : une création retardée de 16 s donne
  // exactement l'échec vu en revue (fenêtre encore ouverte après 15 s, `helpers.js::createLead`). Le choix du lead par son nom
  // et la création du calepinage restent joués à l'écran.
  const nomLead = uniq('ACAL402 Lead')
  await lireJson(await page.request.post(`${API_DJANGO}/crm/leads/`, {
    timeout: 120_000,
    data: { nom: nomLead, ville: 'Casablanca', telephone: telephoneMobileUnique(), type_installation: 'residentiel', facture_hiver: '900' },
  }), 'lead')
  await page.goto('/calepinage/nouveau')
  await page.getByRole('tab', { name: 'Lead' }).click()
  await page.locator('#cal-nouveau-lead').getByRole('combobox').click()
  await page.getByRole('searchbox').fill(nomLead)
  await page.getByRole('option', { name: new RegExp(nomLead) }).first().click()
  await page.locator('#cal-nouveau-nom').fill(uniq('ACAL402 Toiture'))
  await page.getByRole('button', { name: 'Créer le calepinage' }).click()
  await expect(page).toHaveURL(/\/calepinage\/\d+/)
  await expect(page.locator('#rp9-studio-scene')).toBeAttached()
}

test('ACAL402: à 1 440 × 900 la page ne défile plus, carte et bouton d’enregistrement restent visibles', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrirAtelier(page)

  const hauteurs = await page.evaluate(() => ({
    document: document.scrollingElement.scrollHeight, fenetre: window.innerHeight,
  }))
  expect(hauteurs.document).toBeLessThanOrEqual(hauteurs.fenetre + 1)
  await expect(page.locator('#rp9-map')).toBeVisible()
  // ACAL1286 — l'enregistrement est dans le bandeau du projet (coque), plus en bas de page.
  await expect(page.getByTestId('cal-barre-projet').getByTestId('cal-enregistrer-calepinage')).toBeVisible()
  // Coque : aucune mise en page de l'ERP ; bandeau, rail et panneau aux mesures de la maquette Main.
  await expect(page.locator('.layout')).toHaveCount(0)
  const barre = await page.getByTestId('cal-barre-projet').boundingBox()
  expect(Math.round(barre.height)).toBe(56)
  expect([Math.round(barre.x), Math.round(barre.y), Math.round(barre.width)]).toEqual([16, 16, 1408])
  const rail = await page.getByTestId('cal-rail-etapes').boundingBox()
  expect(Math.round(rail.width)).toBe(76)
  const panneau = await page.locator('#rp9-studio-inspecteur').boundingBox()
  expect(Math.round(panneau.width)).toBe(384)
  // L94 (M1) — un avis se pose au-dessus de la carte, entre rail et panneau : aucun des deux ne descend.
  await expect(page.locator('.cal-coque-alertes')).toBeVisible()
  expect([Math.round(panneau.x), Math.round(panneau.y), Math.round(rail.y)]).toEqual([1040, 88, 88])
  // ACAL1801 — la carte est le décor : 1 440 × 900, sous les pièces.
  const decor = await page.locator('#rp9-map').boundingBox()
  expect([Math.round(decor.width), Math.round(decor.height)]).toEqual([1440, 900])
  await expect(page.getByTestId('cal-etape-toit')).toHaveAttribute('aria-current', 'step')

  // L'inspecteur défile seul : la carte garde sa position pendant le défilement.
  const avant = await page.locator('#rp9-map').boundingBox()
  await page.locator('#rp9-studio-inspecteur .cal-panneau-etape-corps').evaluate((el) => { el.scrollTop = el.scrollHeight })
  const apres = await page.locator('#rp9-map').boundingBox()
  expect(Math.round(apres.y)).toBe(Math.round(avant.y))
})

// ACAL1835 — maquette v2 Tablette : plus de tiroir sur tablette ; la coque flottante du bureau à ses mesures.
test('Coque : à 1 180 × 820 (tablette) le panneau d’étape flotte à droite, la carte reste pleine hauteur', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 })
  await ouvrirAtelier(page)
  await page.getByTestId('cal-etape-panneaux').click()

  const barre = await page.getByTestId('cal-barre-projet').boundingBox()
  expect([barre.x, barre.y, barre.width, barre.height].map(Math.round)).toEqual([16, 16, 1148, 60])
  // « À régler » (aucun toit tracé) : le titre ne prend que sa largeur, la phrase tient sur trois lignes (704 px entre rail et panneau) ; la bande ne descend ni rail ni panneau.
  await expect(page.getByTestId('cal-refus-sans-toit')).toBeVisible()
  await expect.poll(async () => Math.round((await page.getByTestId('cal-rail-etapes').boundingBox()).y)).toBe(92)
  expect((await page.locator('.cal-coque-alertes').boundingBox()).height).toBeLessThanOrEqual(72)
  const rail = await page.getByTestId('cal-rail-etapes').boundingBox()
  expect([rail.x, rail.width].map(Math.round)).toEqual([16, 68])
  // À la souris, « Plein écran » et la boussole sont SOUS la pile de zoom, jamais dessus.
  const pile = await Promise.all(['.maplibregl-ctrl-top-right .maplibregl-ctrl-group >> nth=0', '.cal-carte-plein-ecran', '#rp9-compass']
    .map((s) => page.locator(s).boundingBox()))
  for (const [i, b] of pile.slice(1).entries()) expect(b.y).toBeGreaterThanOrEqual(Math.floor(pile[i].y + pile[i].height) - 2) // 2 px : la couture d'une seule pile
  const panneau = page.locator('#rp9-studio-inspecteur')
  await expect(panneau).not.toHaveAttribute('data-tiroir', '1')
  await expect(page.getByRole('button', { name: 'Agrandir ou réduire le panneau du bas' })).toHaveCount(0)
  const boite = await panneau.boundingBox()
  expect([boite.x, boite.y, boite.width, boite.height].map(Math.round)).toEqual([820, 92, 344, 712])
  // La carte est le décor : toute la fenêtre, sous les pièces.
  const decor = await page.locator('#rp9-map').boundingBox()
  expect([decor.width, decor.height].map(Math.round)).toEqual([1180, 820])
  // K6 — au plus 19 contrôles visibles dans le panneau de l'étape Panneaux.
  const controles = await panneau.evaluate((el) => [...el.querySelectorAll('button, a[href], input, select, textarea, [role=tab]')]
    .filter((c) => { const r = c.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(c).visibility !== 'hidden' }).length)
  expect(controles).toBeLessThanOrEqual(19)
})

test('Coque : à 390 × 844 (téléphone) l’atelier tient dans l’écran, rail en barre du bas, aucun défilement horizontal', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await ouvrirAtelier(page)
  const largeur = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(largeur).toBeLessThanOrEqual(390)
  const rail = await page.getByTestId('cal-rail-etapes').boundingBox()
  expect(Math.round(rail.y + rail.height)).toBe(844)
  for (const b of await page.getByTestId('cal-rail-etapes').getByRole('button').all()) {
    const r = await b.boundingBox()
    expect(Math.min(r.width, r.height), 'cible ≥ 44 px').toBeGreaterThanOrEqual(44)
  }
})

// ACAL1286 — sans clé de carte l'atelier ne monte aucun canvas dans `#rp9-map` : ce scénario lit la carte qui REVIENT, il
// lui faut donc le fond de repli (clé factice, style refusé en 403), comme calepinage-mesures-ecran.spec.js::carteRefusee.
async function carteRefusee(context) {
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    await repondreEnModifiant(route, (corps) => {
      corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-acal402', mapboxToken: null }
    })
  })
  await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({
    status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}',
  }))
}

// Lot 97 (fiche L96H-ACAL1286) — catalogue des modules illisible : le message est la seule issue de la page (« Réessayer »).
// Sur une seule ligne, il sortait de sa bulle et poussait le bouton hors de l'écran (x 1508 à 1572 pour 1440 px de large).
for (const [largeur, hauteur] of [[1440, 900], [1180, 820], [390, 844]]) {
  test(`Coque : catalogue des modules illisible à ${largeur} × ${hauteur} — le message tient dans sa bulle, « Réessayer » reste dans l’écran`, async ({ page }) => {
    await page.setViewportSize({ width: largeur, height: hauteur })
    await page.route(/\/calepinages\/\d+\/modules-disponibles\//, (route) => route.fulfill({ status: 503, json: { detail: 'indisponible' } }))
    await ouvrirAtelier(page)
    const message = page.getByTestId('cal-erreur-enregistrement')
    await expect(message).toContainText('Catalogue des modules indisponible', { timeout: 60_000 })
    const bouton = message.getByRole('button', { name: 'Réessayer' })
    await expect(bouton).toBeVisible()
    const mesure = await message.evaluate((el) => {
      const bulle = el.closest('.cal-barre-messages').getBoundingClientRect()
      const b = el.querySelector('button').getBoundingClientRect()
      const texte = document.createRange()
      texte.selectNodeContents(el)
      const t = texte.getBoundingClientRect()
      return { bulle: [bulle.left, bulle.right], bouton: [b.left, b.right, b.top, b.bottom], texte: [t.left, t.right], fenetre: [window.innerWidth, window.innerHeight] }
    })
    expect(mesure.bouton[0], `« Réessayer » commence dans l’écran (${JSON.stringify(mesure)})`).toBeGreaterThanOrEqual(0)
    expect(mesure.bouton[1], `« Réessayer » finit dans l’écran (${JSON.stringify(mesure)})`).toBeLessThanOrEqual(mesure.fenetre[0])
    expect(mesure.bouton[3], '« Réessayer » est dans la hauteur de l’écran').toBeLessThanOrEqual(mesure.fenetre[1])
    expect(mesure.bulle[0], `la bulle commence dans l’écran (${JSON.stringify(mesure)})`).toBeGreaterThanOrEqual(0)
    expect(mesure.bulle[1], `la bulle finit dans l’écran (${JSON.stringify(mesure)})`).toBeLessThanOrEqual(mesure.fenetre[0])
    expect(mesure.texte[0], 'le message ne sort pas de sa bulle à gauche').toBeGreaterThanOrEqual(mesure.bulle[0] - 0.5)
    expect(mesure.texte[1], 'le message ne sort pas de sa bulle à droite').toBeLessThanOrEqual(mesure.bulle[1] + 0.5)
  })
}

test('Coque : une étape pleine (Résultats) masque la carte sans la démonter, et la carte revient', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await carteRefusee(page.context())
  await ouvrirAtelier(page)
  // Lot 69 (toit-vide) — sur le fond de repli l'outil démarre : sans toit tracé, la garde « aucun toit tracé » fermerait
  // l'étape Résultats. Le toit est posé par l'API, puis l'atelier rouvert.
  await poserToitParApi(page.request, page.url().match(/\/calepinage\/(\d+)/)[1])
  await page.reload()
  await expect(page.locator('#rp9-studio-scene')).toBeAttached()
  await expect(page.getByTestId('cal-rail-etapes')).toBeVisible()
  await page.getByTestId('cal-etape-resultats').click()
  await expect(page.getByTestId('cal-coque')).toHaveAttribute('data-cadre', 'plein')
  await expect(page.locator('#rp9-map')).toBeAttached()
  await expect(page.locator('#rp9-studio-scene')).toBeHidden()
  await expect(page.locator('#rp9-studio-inspecteur')).toBeHidden()
  await page.getByTestId('cal-etape-toit').click()
  await expect(page.locator('#rp9-map')).toBeVisible()
  const carte = await page.locator('#rp9-map canvas').first().boundingBox()
  expect(carte?.width ?? 0).toBeGreaterThan(400) // la carte s'est recalée sur sa boîte (resize)
})
