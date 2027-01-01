// ACAL384 — Base visuelle du module Calepinage (@visual), clair + sombre.
// Même mécanique que visual.spec.js (SHOT, thème sombre par localStorage,
// mode présentation éteint). Tourne dans `e2e-full` / `visual-baselines` de
// release-verify.yml (`--grep @visual`), jamais dans le shard par-merge.
// Images de référence : générées SUR RUNNER par le workflow `calepinage-visuel-images.yml` (workflow_dispatch, `--update-snapshots`),
// relues puis rangées sous e2e/calepinage-visuel.spec.js-snapshots/ (sans elles, la spec est rouge). Jamais produites à la main.
// Écrans : liste, atelier (rail + étape toit = page /calepinage/:id), onglets
// production et documents (le registre atelier/onglets.js n'a pas de clé `toit`).
import { expect } from '@playwright/test'
import { testSessionFraiche as test, AUTH_FILE, uniq, gotoLeads, createLead } from './helpers'

const API = '/api/django/calepinage'
// État figé : animations coupées, curseur de saisie caché, échelle CSS (même taille d'image quel que soit l'écran du runner).
const SHOT = { fullPage: true, animations: 'disabled', caret: 'hide', scale: 'css', maxDiffPixelRatio: 0.02 }
const THEMES = ['clair', 'sombre']
// Cachés (injectés dans la page : `toHaveScreenshot` n'a pas d'option `style`, seulement `stylePath`) : les pastilles des cloches
// (nombre de notifications de la base) et le bandeau système « tri quotidien » (état des tâches planifiées du serveur), qui ne sont
// pas un état du calepinage ; le signal « points à régler » des cartes, servi à retardement par le serveur (la hauteur de la carte
// changeait d'un passage à l'autre).
const CACHES = `.nb-badge, [data-testid="bandeau-tri-problemes"] { visibility: hidden !important }
  .cliste-signal { display: none !important }
  *, *::before, *::after { transition: none !important }`

test.describe.configure({ mode: 'serial' })

let calepinageId = null
let titreCal = null
let carteServie = null // null : design-context illisible ; sinon `carte.available` tel que servi
let creeLe = null // horloge de la page figée juste après la création des données (voir `figerHorloge`)

// Lot 90 (ACAL1426) — la spec ne réécrit plus la réponse du serveur : la carte est SERVIE (`design-context.carte.available`) ou les écrans qui en
// ont besoin sautent en le disant. Seul le fournisseur de fond est coupé (403) : l'atelier dessine sur son fond de repli (ACAL377), de façon
// déterministe, avec une vraie clé comme avec la clé de banc que `calepinage-visuel-images.yml` donne à son serveur.
async function tuilesRefusees(context) {
  await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({
    status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}',
  }))
}

// Horloge figée une minute après la création du calepinage : « Modifié il y a … » et les durées relatives ne dépendent plus
// du moment où le runner joue la spec (les heures absolues restent masquées plus bas). Seul `Date` est figé, les minuteries courent.
async function figerHorloge(page) {
  await page.clock.setFixedTime(new Date((creeLe ?? Date.now()) + 60_000))
}

const FIN_DU_CALCUL_MS = 120_000

test.beforeAll(async ({ browser }, testInfo) => {
  test.setTimeout(FIN_DU_CALCUL_MS + 120_000)
  const ctx = await browser.newContext({
    baseURL: testInfo.project.use.baseURL, storageState: AUTH_FILE,
  })
  const page = await ctx.newPage()
  try {
    await gotoLeads(page)
    const nomLead = await createLead(page, { nom: uniq('ACAL384 Lead'), facture: 900, ville: 'Casablanca' })
    await page.goto('/calepinage/nouveau')
    await page.getByRole('tab', { name: 'Lead' }).click()
    await page.locator('#cal-nouveau-lead').getByRole('combobox').click()
    await page.getByRole('searchbox').fill(nomLead)
    await page.getByRole('option', { name: new RegExp(nomLead) }).first().click()
    creeLe = Date.now()
    titreCal = uniq('ACAL384 Toiture')
    await page.locator('#cal-nouveau-nom').fill(titreCal)
    await page.getByRole('button', { name: 'Créer le calepinage' }).click()
    await page.waitForURL(/\/calepinage\/\d+/)
    calepinageId = /\/calepinage\/(\d+)/.exec(new URL(page.url()).pathname)?.[1] ?? null
    const res = await page.request.get(`${API}/calepinages/${calepinageId}/design-context/`)
    if (res.ok()) carteServie = Boolean((await res.json()).carte?.available)
    // L93G-25 — le calcul lancé à la création du lead propose ensuite le matériel : capturé avant sa fin, Documents disait « 7 contrôles
    // sur 17 » et « Non désigné », après « 8 sur 17 » et une ligne de plus (11 % d'écart, sans changement de code). On attend sa fin ;
    // un serveur qui ne le joue pas (aucun calcul en file) garde un seul état, que le compte rendu du test nomme.
    const materiel = async () => {
      const r = await page.request.get(`${API}/calepinages/${calepinageId}/pret-a-envoyer/`)
      return r.ok() ? (await r.json()).controles?.find((c) => c.code === 'materiel_designe')?.valeur_texte ?? '' : ''
    }
    const fini = await expect.poll(materiel, { timeout: FIN_DU_CALCUL_MS, intervals: [2_000] }).toBe('Proposé par le calcul').then(() => true, () => false)
    if (!fini) testInfo.annotations.push({ type: 'calcul du lead', description: `pas fini en ${FIN_DU_CALCUL_MS / 1000} s : « ${await materiel()} »` })
  } finally {
    await ctx.close()
  }
})

// Même précondition que visual.spec.js : mode présentation éteint.
test.beforeEach(async ({ page }) => {
  const me = await page.request.get('/api/django/auth/me/')
  if (!me.ok()) return
  const moi = await me.json()
  if (!moi?.company_mode_presentation_actif) return
  const r = await page.request.patch(`/api/django/companies/${moi.company_id}/`, {
    data: { mode_presentation_actif: false },
  })
  expect(r.ok(), `mode présentation éteint (${r.status()})`).toBeTruthy()
})

const ECRANS = [
  // ACAL1426 — la liste est en cartes (tour 2) : sans filtre elle montrait tous les calepinages de la base, dont le nombre et
  // le contenu changent d'une nuit à l'autre. Filtrée (`?q=`, recherche sur le titre) sur celui du beforeAll : une seule carte.
  { nom: 'liste', carte: false, chemin: () => `/calepinage?q=${encodeURIComponent(titreCal)}`,
    pret: (page) => expect(page.locator('.cliste-carte')).toHaveCount(1) },
  { nom: 'atelier-rail-toit', carte: true, chemin: (id) => `/calepinage/${id}`,
    pret: (page) => expect(page.getByTestId('cal-rail-etapes')).toBeVisible() },
  { nom: 'production', carte: true, panneau: true, chemin: (id) => `/calepinage/${id}?onglet=production&mode=expert`,
    pret: (page) => expect(page.getByTestId('cal-onglet-panneau')).toBeVisible() },
  // ACAL1426 — l'onglet Documents s'ouvre dans la colonne étroite de droite, elle-même une zone qui défile : la capture de l'élément
  // seul sortait tronquée (image de 288 x 7177 px). On capture donc la colonne (`aside`), après avoir amené l'onglet en haut.
  { nom: 'documents', carte: true, panneau: true, colonne: true, chemin: (id) => `/calepinage/${id}?onglet=documents&mode=expert`,
    pret: (page) => expect(page.getByTestId('cal-onglet-panneau')).toBeVisible() },
]

for (const theme of THEMES) {
  for (const ecran of ECRANS) {
    test(`${ecran.nom} — capture ${theme}`, { tag: '@visual' }, async ({ page }) => {
      expect(calepinageId, 'calepinage de départ créé (beforeAll)').not.toBeNull()
      expect(carteServie, 'design-context lisible').not.toBeNull()
      test.skip(ecran.carte && !carteServie,
        'carte non servie : PUBLIC_MAPTILER_KEY (ou PUBLIC_MAPBOX_TOKEN) absent du serveur, l’atelier n’ouvre pas sa carte')
      if (theme === 'sombre') {
        await page.addInitScript(() => {
          try { localStorage.setItem('taqinor-theme', 'dark') } catch { /* mode privé */ }
        })
      }
      await figerHorloge(page)
      if (ecran.carte) await tuilesRefusees(page.context())
      // ACAL1426 — le panneau d'onglet défile sous le bandeau : capturé dans une fenêtre ordinaire, son image dépendait de
      // la position de défilement (4 % de pixels d'écart d'un passage à l'autre). Une fenêtre haute le montre en entier.
      if (ecran.panneau) await page.setViewportSize({ width: 1280, height: 2400 })
      await page.goto(ecran.chemin(calepinageId))
      if (!ecran.carte) await ecran.pret(page)
      if (ecran.carte) {
        // Atelier prêt : le bouton (calepinage neuf ou modifié) OU l'état « ✓ Enregistré … » (rien n'a changé : plus de bouton).
        await expect(page.getByTestId('cal-enregistrer-calepinage').getByRole('button', { name: /Enregistrer le calepinage/ })
          .or(page.getByTestId('cal-enregistrer-calepinage').getByTestId('cal-etat-enregistrement')))
          .toBeEnabled({ timeout: 240_000 })
        await expect(page.locator('#rp9-status')).not.toHaveText(/^Chargement/)
        await ecran.pret(page) // rail ou panneau d'onglet : après le boot de l'atelier (le panneau est un chunk chargé à la demande)
      }
      await page.waitForLoadState('networkidle').catch(() => {})
      await page.evaluate(() => document.fonts.ready) // polices chargées avant toute capture
      // ACAL1426 — coque v2 : la carte est le DÉCOR plein écran ; la masquer peignait toute la page (image d'un seul aplat,
      // identique en clair et en sombre). On ne cache que son rendu (canvas) ; bandeau, rail et panneau restent comparés.
      await page.addStyleTag({ content: ecran.nom === 'atelier-rail-toit' ? `${CACHES}\n#rp9-map canvas { visibility: hidden !important }` : CACHES })
      // Les noms issus de uniq() (suffixe de largeur variable) sont réécrits à l'identique avant la capture : sinon la largeur du
      // texte déplace ses voisins d'un pixel d'un passage à l'autre. Le texte lu est celui du jeu de démonstration, jamais un client.
      await page.evaluate(() => {
        const arbre = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
        for (let n = arbre.nextNode(); n; n = arbre.nextNode()) {
          n.nodeValue = n.nodeValue.replace(/ACAL384 (Lead|Toiture) [0-9a-z]+/g, 'ACAL384 $1 démo')
        }
      })
      const nom = `calepinage-${ecran.nom}-${theme}.png`
      if (ecran.nom === 'liste') {
        // Masqués : la recherche (titre unique), la barre latérale de la coque (logo et repère d'entrée actif : quelques pixels d'écart d'un passage à l'autre), l'heure « Modifié aujourd'hui à … » et les effectifs des puces d'état.
        await expect(page).toHaveScreenshot(nom, { ...SHOT, mask: [page.locator('#cal-q'), page.locator('aside.sidebar'),
          page.locator('.cliste-pied > span:first-child'), page.locator('.cliste-puce-n')] })
      } else if (ecran.panneau) {
        // Le contenu de l'onglet vit sous la carte, dans un conteneur qui défile : la capture
        // « page entière » ne le verrait pas (run 44828700657 : 3 PNG identiques). On capture le panneau.
        const panneau = page.getByTestId('cal-onglet-panneau')
        await panneau.scrollIntoViewIfNeeded()
        let cible = panneau
        if (ecran.colonne) {
          await panneau.evaluate((el) => el.scrollIntoView({ block: 'start' }))
          cible = page.locator('aside.cal-panneau-etape')
        }
        await expect(cible).toHaveScreenshot(nom, { animations: 'disabled', caret: 'hide', scale: 'css', maxDiffPixelRatio: 0.02 })
      } else {
        // L'heure de « Enregistré à … » vient de l'horloge : masquée.
        await expect(page).toHaveScreenshot(nom, { ...SHOT,
          mask: [page.getByTestId('cal-etat-enregistrement')] })
      }
    })
  }
}
