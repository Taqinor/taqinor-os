import { test } from '@playwright/test'
import { amorcer, cap, ecrire } from './_e1lib'
test('1651a vider mode meteo', async ({ page }) => {
  test.setTimeout(250_000)
  await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = {}
  await page.goto('/calepinage/reglages'); await page.waitForTimeout(4000)
  const lig = page.getByTestId('calx69-ligne-mode_meteo'); await lig.scrollIntoViewIfNeeded()
  const champ = lig.locator('[data-testid=calx69-valeur-mode_meteo] input, [data-testid=calx69-valeur-mode_meteo] select').first()
  r.avant = await champ.evaluate((e) => e.tagName + ':' + e.value + ':' + [...(e.options || [])].map(o => o.value + '=' + o.textContent).join('/'))
  r.ligneAvant = await lig.innerText()
  await cap(page, 'ACAL1651-0-reglage-avant')
  if ((await champ.evaluate((e) => e.tagName)) === 'SELECT') await champ.selectOption(''); else await champ.fill('')
  await lig.locator('[data-testid=calx69-source-mode_meteo] select').selectOption(''); await lig.locator('[data-testid=calx69-reference-mode_meteo] input').fill('')
  r.ligneApres = await lig.innerText()
  await page.getByTestId('calx69-enregistrer').scrollIntoViewIfNeeded(); await page.getByTestId('calx69-enregistrer').click(); await page.waitForTimeout(3500)
  r.message = await page.getByTestId('calx69-message').innerText().catch(() => null)
  r.erreursChamps = await page.locator('[data-testid^=calx69-erreur-]').allInnerTexts()
  await lig.scrollIntoViewIfNeeded(); await cap(page, 'ACAL1651-1-reglage-vide')
  await page.reload(); await page.waitForTimeout(4000)
  r.relu = await page.getByTestId('calx69-ligne-mode_meteo').locator('select,input').first().evaluate((e) => e.value).catch(() => null)
  ecrire('ACAL1651a', r)
})
