import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('2088b', async ({ page }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  await ouvrir(page, 44, '?mode=expert'); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2500)
  R.sous = await page.getByTestId('cal-projet-sous-titre').innerText()
  const cp = page.getByText('Comparer les poses', { exact: true }).first()
  await cp.scrollIntoViewIfNeeded(); await cp.click().catch(e => R.cpErr = String(e).slice(0,150)); await page.waitForTimeout(2000)
  await cap(page, 'ACAL2088r_549_comparer')
  R.cmp = (await page.locator('body').innerText()).split('\n').filter((l) => /Aucun module|retrait de rive|Densité maximale|Est-Ouest dos|Couvre/i.test(l)).map(l=>l.trim())
  // 574 : type de toit sur pan existant
  const pente = page.getByRole('button', { name: /Toit en pente/ }).first()
  await pente.scrollIntoViewIfNeeded(); R.penteAvant = await pente.getAttribute('aria-pressed')
  await pente.click(); await page.waitForTimeout(2500)
  R.penteApres = await pente.getAttribute('aria-pressed')
  R.platApres = await page.getByRole('button', { name: /^Toit plat/ }).first().getAttribute('aria-pressed')
  R.msg574 = (await page.locator('body').innerText()).split('\n').filter((l) => /type de toit|refus|impossible|ne peut|pente|plat/i.test(l)).map(l=>l.trim()).slice(0,12)
  await cap(page, 'ACAL2088r_574_apres')
  ecrire('ACAL2088r_b', R)
})
