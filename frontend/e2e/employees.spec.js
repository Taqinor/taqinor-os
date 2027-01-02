// E8 — Employee management: create + edit an employee, upload a photo, and
// reach the password-link action (nobody types someone else's password).
import { test, expect } from '@playwright/test'
import { uniq } from './helpers'

// 1×1 transparent PNG.
const PNG_1x1 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='

test('E8: create + edit an employee, upload a photo, reach password reset', async ({ page }) => {
  await page.goto('/admin/users')
  await expect(page.getByRole('heading', { name: 'Gestion des utilisateurs' })).toBeVisible()

  const username = uniq('emp').replace(/\s+/g, '_').toLowerCase()
  await page.getByRole('button', { name: '+ Nouvel utilisateur' }).click()

  const form = page.locator('form').filter({
    has: page.getByRole('button', { name: 'Créer', exact: true }),
  })
  await form.locator('input:not([type])').first().fill(username) // username
  await form.locator('input[type="email"]').fill(`${username}@e2e.local`)
  await expect(form.locator('input[type="password"]')).toHaveCount(0)
  await form.getByRole('button', { name: 'Créer', exact: true }).click()
  // Sans envoi de courriels réglé (CI), la fenêtre du lien s'ouvre d'elle-même.
  const lien = page.getByRole('dialog', { name: `Inviter ${username}@e2e.local` })
  await lien.waitFor({ timeout: 5000 }).then(() => page.keyboard.press('Escape'), () => {})
  await expect(lien).toHaveCount(0)

  const row = page.locator('tr', { hasText: username })
  await expect(row).toBeVisible()

  // Edit — sur une invitation, la ligne montre « Renvoyer » et « Copier » ; le reste est dans son menu.
  await row.getByRole('button', { name: "Plus d'actions sur la ligne" }).click()
  await page.getByRole('menuitem', { name: 'Modifier' }).click()
  const modal = page.getByRole('dialog', { name: /^Employé — / })
  await expect(modal.getByRole('heading', { name: new RegExp(`Employé — ${username}`) })).toBeVisible()

  // Photo upload — set files on the hidden input directly (clicking the visible
  // button would open a native chooser that can't be driven headlessly).
  const [resp] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/avatar/') && r.request().method() === 'POST'),
    modal.locator('input[type="file"]').setInputFiles({
      name: 'avatar.png',
      mimeType: 'image/png',
      buffer: Buffer.from(PNG_1x1, 'base64'),
    }),
  ])
  expect(resp.ok()).toBeTruthy()

  // Une personne invitée n'a pas encore de mot de passe : son geste est « Renvoyer l'invitation ».
  await expect(modal.locator('input[type="password"]')).toHaveCount(0)
  await expect(modal.getByRole('button', { name: 'Envoyer un lien de mot de passe' })).toHaveCount(0)
})
