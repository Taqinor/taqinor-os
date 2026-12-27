// ACAL521 — le relevé de l'horizon AU TÉLÉPHONE, rejoué sous WebKit avec des capteurs SIMULÉS.
// Playwright ne fournit aucun capteur d'orientation : un script d'initialisation expose
// `DeviceOrientationEvent.requestPermission` et émet des `deviceorientation` (cap iOS
// `webkitCompassHeading`, téléphone debout : beta 90, gamma 0 → hauteur 0°). La boussole réelle
// d'un appareil reste à essayer sur un vrai iPhone (hors CI). Aucune attente à durée fixe.
import { expect, devices } from '@playwright/test'
import { testSessionFraiche as test, gotoLeads, createLead, uniq, repondreEnModifiant } from './helpers'

// Appareil WebKit (iPhone 13) pour TOUT le fichier : lance WebKit même sous le projet `chromium`
// (même mécanisme que `calepinage-atelier-telephone.spec.js`, ACAL482).
// ACAL1815 — `E2E_MOTEUR_TELEPHONE=chromium` : même appareil (390 × 664, tactile) joué sous Chromium quand WebKit n'est
// pas installé ; la mise en page mesurée vient de la feuille de style, pas du moteur. Par défaut : WebKit.
const SOUS_CHROMIUM = process.env.E2E_MOTEUR_TELEPHONE === 'chromium'
test.use(SOUS_CHROMIUM ? { ...devices['iPhone 13'], defaultBrowserType: 'chromium' } : { ...devices['iPhone 13'] })

const API = '/api/django/calepinage'
const CAPS = Array.from({ length: 12 }, (_, i) => i * 30) // 0 à 330°, pas de 30°

/** Capteurs simulés : `permission` = réponse de `requestPermission` ; `window.__viser(cap)` émet un cap. */
const simulerCapteurs = (page, permission) => page.addInitScript((reponse) => {
  window.DeviceOrientationEvent = class extends Event {
    static requestPermission() { return Promise.resolve(reponse) }
  }
  window.__viser = (cap) => {
    const evt = new Event('deviceorientation')
    Object.assign(evt, { webkitCompassHeading: cap, beta: 90, gamma: 0, alpha: 0 })
    window.dispatchEvent(evt)
  }
}, permission)

/** Un lead, un calepinage créé comme dans `calepinage-onglets.spec.js`, l'onglet `horizon` ouvert. */
async function ouvrirHorizon(page) {
  // Le runner n'a pas de clé MapTiler : sans elle la carte n'existe pas, ni la pastille « Caler le fond » que mesure
  // ACAL1815. La carte est rendue disponible avec une clé factice, tuiles refusées (fond neutre), comme
  // `calepinage-mesures-ecran.spec.js::carteRefusee`.
  await page.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    await repondreEnModifiant(route, (corps) => {
      corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-acal521', mapboxToken: null }
    })
  })
  await page.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({
    status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}',
  }))
  await gotoLeads(page)
  const nomLead = await createLead(page, { nom: uniq('ACAL521 Lead'), facture: 700, ville: 'Casablanca' })
  await page.goto('/calepinage/nouveau')
  await expect(page.getByRole('heading', { name: 'Nouveau calepinage' })).toBeVisible()
  await page.getByRole('tab', { name: 'Lead' }).click()
  await page.locator('#cal-nouveau-lead').getByRole('combobox').click()
  await page.getByRole('searchbox').fill(nomLead)
  await page.getByRole('option', { name: new RegExp(nomLead) }).first().click()
  await page.locator('#cal-nouveau-nom').fill(uniq('ACAL521 Toiture'))
  await page.getByRole('button', { name: 'Créer le calepinage' }).click()
  await expect(page).toHaveURL(/\/calepinage\/\d+/)
  // La fiche créée finit de s'ouvrir AVANT qu'on la quitte : sous WebKit, `goto` partait pendant la navigation de la
  // création et était interrompu (« interrupted by another navigation to /calepinage/<id> »).
  await expect(page.getByTestId('cal-rail-etapes')).toBeVisible()
  const id = /\/calepinage\/(\d+)/.exec(new URL(page.url()).pathname)[1]
  // Coque (22/11) : le panneau d'onglet « horizon » est celui du mode expert (en guidé, pas de rail d'onglets).
  await page.goto(`/calepinage/${id}?onglet=horizon&mode=expert`)
  await expect(page.getByTestId('cal-onglet-horizon')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('cal-horizon')).toBeVisible()
  return id
}

// Lot 90 — ce que l'utilisateur VOIT et touche sur la barre du bas : la pièce du dessus (`elementFromPoint`) sur une grille de points serrée
// (8 px, plus petite que toute commande de 44 px). La pastille vit dans une colonne qui défile et qui la COUPE au-dessus de la barre :
// comparer les boîtes la disait « sur la barre » alors qu'elle n'y est ni peinte ni touchable.
const piecesSurLaBarre = (page) => page.evaluate(() => {
  const barre = document.querySelector('.cal-rail')
  const r = barre.getBoundingClientRect()
  if (r.width < 300 || r.height < 44) return [`barre du bas non mesurable (${r.width} × ${r.height})`]
  const dessus = new Set()
  for (let y = r.top + 2; y < Math.min(r.bottom, window.innerHeight) - 1; y += 8) {
    for (let x = r.left + 2; x < r.right - 1; x += 8) {
      const e = document.elementFromPoint(x, y)
      if (!barre.contains(e)) dessus.add(e?.id || e?.className?.toString() || e?.tagName)
    }
  }
  return [...dessus]
})

const debordement = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

test('ACAL521 : le navigateur joué est bien WebKit', async ({ browserName }) => {
  test.skip(SOUS_CHROMIUM, 'rejeu volontaire sous Chromium (WebKit absent de la machine)')
  expect(browserName, 'la surcharge d’appareil n’a pas lancé WebKit').toBe('webkit')
})

test('ACAL521 : douze visées simulées donnent un profil enregistré avec son relevé', async ({ page }) => {
  await simulerCapteurs(page, 'granted')
  const id = await ouvrirHorizon(page)

  await page.getByText('Relever au téléphone').click()
  await page.getByTestId('horizon-tel-demarrer').click()
  await page.getByTestId('horizon-tel-precision').fill('10')
  const viser = page.getByTestId('horizon-tel-viser')
  for (const cap of CAPS) {
    await page.evaluate((c) => window.__viser(c), cap)
    await expect(viser, `visée ${cap}° : bouton inactif`).toBeEnabled()
    await viser.click()
  }
  await expect(page.getByTestId('cal-horizon-points').locator('li')).toHaveCount(CAPS.length)
  expect(await debordement(page), 'défilement horizontal (px)').toBeLessThanOrEqual(0)

  await page.getByRole('button', { name: 'Enregistrer le profil' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Profil d’horizon enregistré' })).toBeVisible()

  // ACAL1815 — à 390 × 664 : le message est SOUS le bouton (sans le recouvrir), champs et bouton ≥ 44 px de haut,
  // la pastille « Caler le fond » (si elle est affichée) ne recouvre pas la barre du bas.
  const boite = (loc) => loc.first().boundingBox()
  const bouton = await boite(page.getByRole('button', { name: 'Enregistrer le profil' }))
  const message = await boite(page.getByRole('status').filter({ hasText: 'Profil d’horizon enregistré' }))
  expect(message.y, 'message sous le bouton (pas sur sa rangée)').toBeGreaterThanOrEqual(bouton.y + bouton.height - 1)
  expect(bouton.height, 'hauteur du bouton Enregistrer le profil').toBeGreaterThanOrEqual(44)
  for (const champ of ['azimut', 'hauteur']) {
    const b = await boite(page.getByTestId(`cal-horizon-champ-${champ}`).locator('input'))
    expect(b.height, `hauteur du champ ${champ}`).toBeGreaterThanOrEqual(44)
  }
  const pastille = page.locator('#rp9-fond-chip')
  // ACAL1815 (revue) — INCONDITIONNEL : la pastille est affichée dans cet état (jamais masquée par `ensureCalageChip`) ;
  // un `if (isVisible)` laissait passer le test sans rien mesurer. Si elle disparaît, c'est le test qui échoue.
  await expect(pastille, 'la pastille « Caler le fond » doit être affichée dans cet état').toBeVisible()
  expect(await piecesSurLaBarre(page), 'ce qui recouvre la barre du bas (dont « Caler le fond »)').toEqual([])

  // Le document de conception se lit sur `layout/` (le détail du calepinage ne le porte plus).
  const detail = await page.request.get(`${API}/calepinages/${id}/layout/`)
  expect(detail.ok(), `GET layout (${detail.status()})`).toBeTruthy()
  const profil = (await detail.json())?.roof_layout?.horizonProfile
  expect(profil?.points, 'points enregistrés').toHaveLength(CAPS.length)
  expect(profil.source).toBe('saisie')
  expect(profil.releve).toMatchObject({ mode: 'telephone', precisionDeg: 10 })
})

test('ACAL521 : une permission refusée bascule en saisie manuelle', async ({ page }) => {
  await simulerCapteurs(page, 'denied')
  await ouvrirHorizon(page)

  await page.getByText('Relever au téléphone').click()
  await page.getByTestId('horizon-tel-demarrer').click()
  await expect(page.getByRole('status').filter({ hasText: /saisissez l.azimut et la hauteur à la main/ })).toBeVisible()

  // L'ajout manuel reste utilisable.
  await page.getByTestId('cal-horizon-champ-azimut').locator('input').fill('45')
  await page.getByTestId('cal-horizon-champ-hauteur').locator('input').fill('8')
  await page.getByRole('button', { name: 'Ajouter le point' }).click()
  await expect(page.getByTestId('cal-horizon-points').locator('li')).toContainText('45')
  expect(await debordement(page), 'défilement horizontal (px)').toBeLessThanOrEqual(0)
})

/** Les boîtes que la ligne ACAL1815 compare (px), lues sur le rendu à 390 × 664. */
const boite = (loc) => loc.first().boundingBox()
const chevauche = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y

test('ACAL1815 : après Enregistrer le profil, message et bouton ne se chevauchent pas ; la pastille ne couvre pas la barre du bas', async ({ page }) => {
  await simulerCapteurs(page, 'granted')
  await ouvrirHorizon(page)
  await page.getByText('Relever au téléphone').click()
  await page.getByTestId('horizon-tel-demarrer').click()
  await page.getByTestId('horizon-tel-precision').fill('10')
  const viser = page.getByTestId('horizon-tel-viser')
  for (const cap of CAPS.slice(0, 10)) {
    await page.evaluate((c) => window.__viser(c), cap)
    await expect(viser, `visée ${cap}° : bouton inactif`).toBeEnabled()
    await viser.click()
  }
  await expect(page.getByTestId('cal-horizon-points').locator('li')).toHaveCount(10)
  const enregistrer = page.getByRole('button', { name: 'Enregistrer le profil' })
  await enregistrer.click()
  const message = page.getByRole('status').filter({ hasText: 'Profil d’horizon enregistré' })
  await expect(message).toBeVisible()
  const [b, m] = [await boite(enregistrer), await boite(message)]
  expect(chevauche(b, m), 'le message recouvre le bouton').toBe(false)
  expect(m.y, 'le message est SOUS le bouton, pas sur sa rangée').toBeGreaterThanOrEqual(b.y + b.height - 1)
  expect(m.width, 'le message prend la pleine largeur du panneau').toBeGreaterThan(b.width)
  expect(b.height, 'hauteur du bouton').toBeGreaterThanOrEqual(44)
  for (const champ of ['azimut', 'hauteur']) {
    expect((await boite(page.getByTestId(`cal-horizon-champ-${champ}`).locator('input'))).height, `champ ${champ}`).toBeGreaterThanOrEqual(44)
  }
  const pastille = page.locator('#rp9-fond-chip')
  await expect(pastille, 'la pastille « Caler le fond » doit être affichée').toBeVisible()
  expect(await piecesSurLaBarre(page), 'ce qui recouvre la barre du bas (dont « Caler le fond »)').toEqual([])
})
