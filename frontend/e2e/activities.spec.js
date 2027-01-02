// E9 — Typed activities: log an activity on a lead (assigned to me, due today)
// and see it in the cockpit (/activites).
import { test, expect } from '@playwright/test'
import { gotoLeads, createLead, openLead, uniq, ADMIN } from './helpers'

test('E9: log an activity and see it in the cockpit', async ({ page }) => {
  await gotoLeads(page)
  const name = await createLead(page, { nom: uniq('Activity') })
  await openLead(page, name)
  const modal = page.locator('[role="dialog"]').filter({ has: page.locator('.modal-title') })

  // Les activités vivent dans le groupe « Origine et suivi » de la fiche (plus d'onglet) : on l'ouvre s'il est fermé.
  const groupe = modal.getByRole('button', { name: /Origine et suivi/ })
  if ((await groupe.getAttribute('aria-expanded')) !== 'true') await groupe.click()
  await modal.getByRole('button', { name: /Planifier une activité/ }).click()
  const summary = uniq('Appel')
  const actForm = modal.locator('.act-form')

  // Assign to the logged-in admin so it lands in their cockpit.
  await actForm.locator('.ap-trigger').click()
  await page.locator('.ap-menu .ap-item', { hasText: ADMIN.username }).click()
  await actForm.locator('input[placeholder="ex: Appeler pour la visite"]').fill(summary)
  await actForm.getByRole('button', { name: 'Créer' }).click()

  // Shows in the lead's own activity list…
  await expect(modal.locator('.act-list')).toContainText(summary)

  // …and in the cockpit. The activity is displayed TWICE on /activites: once in
  // the personal work queue (« Ma file », VX83 — every open activity assigned to
  // the user, never truncated) and once in its due-date bucket table below. An
  // unscoped getByText therefore violates strict mode. « Ma file » IS the
  // logged-in user's own cockpit this test is about, so we scope on it.
  await page.goto('/activites')
  await expect(page.getByRole('table', { name: 'Ma file' }).getByText(summary)).toBeVisible()
})
