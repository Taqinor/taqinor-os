// E2 — Login is the app entry point: valid login lands in the app; invalid
// login is rejected. Runs COLD (no shared auth state) to exercise the real UI.
import { test, expect } from '@playwright/test'
import { uiLogin, ADMIN } from './helpers'

test.use({ storageState: { cookies: [], origins: [] } })

test('E2: invalid login is rejected', async ({ page }) => {
  await uiLogin(page, { username: ADMIN.username, password: 'definitely-wrong' })
  // TR-13 — the message sits under the password field and tells what to do.
  const errorMessage = page.locator('#login-erreur')
  await expect(errorMessage).toBeVisible()
  await expect(errorMessage).toContainText('Identifiant ou mot de passe incorrect.')
  // Stayed on the login screen — never reached the app (ODY3: the app now
  // opens on the home menu `/apps`, not `/dashboard`).
  await expect(page).toHaveURL(/\/login/)
  await expect(page).not.toHaveURL(/\/apps/)
})

test('E2: valid login lands in the app', async ({ page }) => {
  await uiLogin(page, ADMIN)
  // ODY3 — the front door is the home menu: the grid of MY apps.
  await expect(page).toHaveURL(/\/apps/)
  await expect(page.getByRole('heading', { name: 'Mes applications' })).toBeVisible()
})
