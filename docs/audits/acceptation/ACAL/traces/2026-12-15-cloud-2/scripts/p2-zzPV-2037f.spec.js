import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { amorcer, ecrire } from './_e2lib'
test('2037 restaurer', async ({ page }) => {
  const av = JSON.parse(readFileSync('/home/user/sortie/p2/ACAL2037r_reglage.json', 'utf8')).avant
  await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/calepinage/reglages'); await page.waitForTimeout(3500)
  const l = page.getByTestId('calx69-ligne-salissure_mensuelle_pct'); await l.scrollIntoViewIfNeeded()
  await l.locator('[data-testid^=calx69-valeur]').locator('input,textarea').first().fill(av.v)
  await l.locator('[data-testid^=calx69-source] select').selectOption(av.s)
  await l.locator('[data-testid^=calx69-reference] input').fill(av.r)
  await page.getByTestId('calx69-enregistrer').click(); await page.waitForTimeout(3000)
  ecrire('ACAL2037r_restaure', { msg: await page.getByTestId('calx69-message').innerText().catch(() => null) })
})
