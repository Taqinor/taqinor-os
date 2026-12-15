import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, OUT, rect } from './_e1lib'
test('1547', async ({ page, context, request }) => {
  test.setTimeout(450_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await carteRefusee(context); await amorcer(page)
  const c = await creerCal(request, 'E1-1547', rect({ W: 12.4, H: 8.6, n: 16 }))
  const err = await ouvrir(page, c.id, '?mode=expert'); await page.waitForTimeout(2500)
  const R = { id: c.id, err }
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(4000); await page.getByRole('tab', { name: /Cheminement/ }).click(); await page.waitForTimeout(4000)
  const bloc = page.getByTestId('acal641-bloc')
  R.blocPresent = await bloc.count()
  if (!R.blocPresent) { await cap(page, 'ACAL1547-0-pas-de-bloc'); R.texte = (await page.locator('body').innerText()).slice(0, 1500); writeFileSync(`${OUT}/ACAL1547.json`, JSON.stringify(R, null, 2)); return }
  await bloc.scrollIntoViewIfNeeded(); await page.waitForTimeout(500)
  R.avant = await bloc.innerText()
  await cap(page, 'ACAL1547-1-avant')
  const motif = page.locator('[data-testid^=acal641-motif-]').first(), point = page.locator('[data-testid^=acal641-point-]').first()
  R.motifOptions = await motif.locator('option').allInnerTexts(); R.pointOptions = (await point.locator('option').allInnerTexts()).slice(0, 20)
  await motif.selectOption({ label: 'Aller-retour' })
  await point.selectOption({ label: 'Module n° 14' })
  await cap(page, 'ACAL1547-2-saisi')
  await page.getByTestId('acal641-enregistrer').click(); await page.waitForTimeout(2500)
  R.apresEnreg = await bloc.innerText()
  await cap(page, 'ACAL1547-3-enregistre')
  await page.reload(); await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(4000)
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(4000); await page.getByRole('tab', { name: /Cheminement/ }).click(); await page.waitForTimeout(4000)
  const b2 = page.getByTestId('acal641-bloc'); await b2.scrollIntoViewIfNeeded(); await page.waitForTimeout(500)
  const m2 = page.locator('[data-testid^=acal641-motif-]').first(), p2 = page.locator('[data-testid^=acal641-point-]').first()
  R.apresF5 = { motif: await m2.evaluate((s) => s.selectedOptions[0].textContent), point: await p2.evaluate((s) => s.selectedOptions[0].textContent), texte: await b2.innerText() }
  await cap(page, 'ACAL1547-4-apres-F5')
  writeFileSync(`${OUT}/ACAL1547.json`, JSON.stringify(R, null, 2))
})
