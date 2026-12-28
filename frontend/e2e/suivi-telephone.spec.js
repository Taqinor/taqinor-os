// L5S-251 — le suivi commercial au téléphone (390 × 844) : la page ne défile pas de côté, et le dernier
// onglet des périodes (« 7 derniers jours ») s'amène à l'écran et se clique. Aucune donnée créée : les
// onglets existent que la file soit vide ou non.
import { expect } from '@playwright/test'
import { testSessionFraiche as test } from './helpers'

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

async function ouvrir(page, chemin) {
  await page.goto(chemin)
  // Au téléphone le cadre de l'ERP reste : son titre, puis la coque du suivi.
  await expect(page.locator('.header-title')).toBeVisible()
  await expect(page.locator('.cs-coque')).toBeVisible()
  await page.waitForLoadState('networkidle').catch(() => {})
}

async function pasDeDefilementDeCote(page, chemin) {
  const depasse = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(depasse, `défilement de côté sur ${chemin}`).toBeLessThanOrEqual(0)
}

test('suivi au téléphone : le cockpit ne défile pas de côté', async ({ page }) => {
  await ouvrir(page, '/crm/cockpit')
  await pasDeDefilementDeCote(page, '/crm/cockpit')
})

test('suivi au téléphone : « 7 derniers jours » s’atteint sans que la page défile de côté', async ({ page }) => {
  await ouvrir(page, '/crm/relances')
  await pasDeDefilementDeCote(page, '/crm/relances')
  const onglet = page.getByRole('tab', { name: '7 derniers jours' })
  await onglet.scrollIntoViewIfNeeded()
  await expect(onglet).toBeInViewport()
  await onglet.click()
  await expect(onglet).toHaveAttribute('aria-selected', 'true')
  await pasDeDefilementDeCote(page, '/crm/relances')
})

test('suivi au téléphone : les quatre périodes sont entières à l’écran, sans les faire défiler', async ({ page }) => {
  await ouvrir(page, '/crm/relances')
  const onglets = page.locator('[role="tab"][aria-controls="suivi-liste"]')
  await expect(onglets).toHaveCount(4)
  for (const onglet of await onglets.all()) {
    // ratio 1 : l'onglet tient tout entier dans l'écran, son libellé n'est pas coupé par le bord.
    await expect(onglet).toBeInViewport({ ratio: 1 })
    const boite = await onglet.boundingBox()
    expect(boite.height).toBeGreaterThanOrEqual(44)
  }
})
