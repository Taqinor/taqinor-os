// ACAL384 — Base visuelle du module Calepinage (@visual), clair + sombre.
// Même mécanique que visual.spec.js (SHOT, thème sombre par localStorage,
// mode présentation éteint). Tourne dans `e2e-full` / `visual-baselines` de
// release-verify.yml (`--grep @visual`), jamais dans le shard par-merge.
// Images de référence : `--update-snapshots`, relues puis committées par Reda
// sous calepinage-visuel.spec.js-snapshots/ (sans elles, la spec est rouge).
// Écrans : liste, atelier (rail + étape toit = page /calepinage/:id), onglets
// production et documents (le registre atelier/onglets.js n'a pas de clé `toit`).
import { test, expect } from '@playwright/test'
import { AUTH_FILE, uniq, gotoLeads, createLead } from './helpers'

const API = '/api/django/calepinage'
const SHOT = { fullPage: true, animations: 'disabled', maxDiffPixelRatio: 0.02 }
const THEMES = ['clair', 'sombre']

test.describe.configure({ mode: 'serial' })

let calepinageId = null
let titreCal = null
let designContextOk = false

// Fond de repli ACAL377 (même montage que acceptation/acal6.spec.js::carteRefusee) : le serveur
// « publie » une clé factice, le style d'imagerie répond 403 -> l'atelier dessine sur son fond de
// repli, sans MapTiler, de façon déterministe (le runner n'a aucune clé).
async function carteRefusee(context) {
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    const reelle = await route.fetch()
    const corps = await reelle.json()
    corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-acal384', mapboxToken: null }
    await route.fulfill({ response: reelle, json: corps })
  })
  await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({
    status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}',
  }))
}

test.beforeAll(async ({ browser }, testInfo) => {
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
    titreCal = uniq('ACAL384 Toiture')
    await page.locator('#cal-nouveau-nom').fill(titreCal)
    await page.getByRole('button', { name: 'Créer le calepinage' }).click()
    await page.waitForURL(/\/calepinage\/\d+/)
    calepinageId = /\/calepinage\/(\d+)/.exec(new URL(page.url()).pathname)?.[1] ?? null
    const res = await page.request.get(`${API}/calepinages/${calepinageId}/design-context/`)
    designContextOk = res.ok()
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
  { nom: 'documents', carte: true, panneau: true, chemin: (id) => `/calepinage/${id}?onglet=documents&mode=expert`,
    pret: (page) => expect(page.getByTestId('cal-onglet-panneau')).toBeVisible() },
]

for (const theme of THEMES) {
  for (const ecran of ECRANS) {
    test(`${ecran.nom} — capture ${theme}`, { tag: '@visual' }, async ({ page }) => {
      test.skip(ecran.carte && !designContextOk,
        'design-context illisible : l’atelier ne peut pas booter même sur le fond de repli (ACAL377)')
      test.skip(calepinageId == null, 'calepinage de départ non créé (beforeAll)')
      if (theme === 'sombre') {
        await page.addInitScript(() => {
          try { localStorage.setItem('taqinor-theme', 'dark') } catch { /* mode privé */ }
        })
      }
      if (ecran.carte) await carteRefusee(page.context())
      // ACAL1426 — le panneau d'onglet défile sous le bandeau : capturé dans une fenêtre ordinaire, son image dépendait de
      // la position de défilement (4 % de pixels d'écart d'un passage à l'autre). Une fenêtre haute le montre en entier.
      if (ecran.panneau) await page.setViewportSize({ width: 1280, height: 2400 })
      await page.goto(ecran.chemin(calepinageId))
      await ecran.pret(page)
      if (ecran.carte) {
        // Atelier prêt : le bouton (calepinage neuf ou modifié) OU l'état « ✓ Enregistré … » (rien n'a changé : plus de bouton).
        await expect(page.getByTestId('cal-enregistrer-calepinage').getByRole('button', { name: /Enregistrer le calepinage/ })
          .or(page.getByTestId('cal-enregistrer-calepinage').getByTestId('cal-etat-enregistrement')))
          .toBeEnabled({ timeout: 240_000 })
        await expect(page.locator('#rp9-status')).not.toHaveText(/^Chargement/)
      }
      await page.waitForLoadState('networkidle').catch(() => {})
      // Noms/dates dérivent d'uniq() et de l'horloge : masqués (inerte si rien ne matche).
      const nomUniq = page.getByText(/ACAL384/) // noms issus de uniq() : masqués
      const nom = `calepinage-${ecran.nom}-${theme}.png`
      if (ecran.nom === 'liste') {
        // Masqués : la recherche (titre unique), l'heure « Modifié aujourd'hui à … » et les effectifs des puces d'état.
        await expect(page).toHaveScreenshot(nom, { ...SHOT, mask: [nomUniq, page.locator('#cal-q'),
          page.locator('.cliste-pied > span:first-child'), page.locator('.cliste-puce-n')] })
      } else if (ecran.panneau) {
        // Le contenu de l'onglet vit sous la carte, dans un conteneur qui défile : la capture
        // « page entière » ne le verrait pas (run 44828700657 : 3 PNG identiques). On capture le panneau.
        const panneau = page.getByTestId('cal-onglet-panneau')
        await panneau.scrollIntoViewIfNeeded()
        await expect(panneau).toHaveScreenshot(nom, { animations: 'disabled', maxDiffPixelRatio: 0.02, mask: [nomUniq] })
      } else {
        // ACAL1426 — coque v2 : la carte est le DÉCOR plein écran ; la masquer peignait toute la page (image d'un seul aplat,
        // identique en clair et en sombre). On ne cache que son rendu (canvas) ; bandeau, rail et panneau restent comparés.
        // L'heure de « Enregistré à … » vient de l'horloge : masquée.
        await expect(page).toHaveScreenshot(nom, { ...SHOT, style: '#rp9-map canvas { visibility: hidden !important }',
          mask: [nomUniq, page.getByTestId('cal-etat-enregistrement')] })
      }
    })
  }
}
