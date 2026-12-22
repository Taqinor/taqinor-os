// ACHT1990 — Chantiers : accessibilité MESURÉE (axe-core) sur la liste et la fiche, jouée à chaque PR.
// Zéro violation sérieuse ou critique ; le focus clavier est visible sur le premier bouton de la page.
// Le chantier de démo est créé par l'API puis supprimé (patron installations.spec.js) ; aucune attente fixe.
import AxeBuilder from '@axe-core/playwright'
import { test, expect } from '@playwright/test'
import { uniq } from './helpers'

const createdChantiers = []

test.afterEach(async ({ request }) => {
  await Promise.all(createdChantiers.splice(0).map((id) => (
    request.delete(`/api/django/installations/chantiers/${id}/`).catch(() => null)
  )))
})

async function violationsGraves(page) {
  const res = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  return res.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id} (${v.impact}) : ${v.nodes.map((n) => n.target.join(' ')).slice(0, 5).join(' | ')}`)
}

test('A11Y-INSTALL-1: /chantiers sans violation sérieuse ou critique', async ({ page }) => {
  await page.goto('/chantiers')
  await expect(page.getByRole('main').first()).toBeVisible()
  expect(await violationsGraves(page)).toEqual([])
})

test('A11Y-INSTALL-2: /chantiers?id= (fiche) sans violation, focus visible', async ({ page }) => {
  const res = await page.request.post('/api/django/installations/chantiers/', {
    data: { site_ville: uniq('A11yVille') },
  })
  expect(res.ok()).toBeTruthy()
  const { id } = await res.json()
  createdChantiers.push(id)

  await page.goto(`/chantiers?id=${id}`)
  const fiche = page.getByRole('dialog')
  await expect(fiche).toBeVisible()
  expect(await violationsGraves(page)).toEqual([])

  const bouton = fiche.getByRole('button').first()
  await bouton.focus()
  await expect(bouton).toBeFocused()
  const trace = await bouton.evaluate((el) => {
    const s = getComputedStyle(el)
    return { outline: s.outlineStyle, ombre: s.boxShadow }
  })
  expect(trace.outline !== 'none' || trace.ombre !== 'none').toBeTruthy()
})
