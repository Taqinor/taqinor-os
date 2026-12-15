import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('2087d', async ({ page }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 390, height: 844 })
  const R = {}
  await ouvrir(page, 34, '?mode=expert'); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3000)
  R.liens = await page.locator('a[href="/ventes/devis/7"]').evaluateAll((a) => a.map((x) => { const r = x.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height), getComputedStyle(x).visibility] }))
  // tire le panneau du bas vers le haut
  const poignee = page.locator('[data-testid*=sheet], [data-testid*=tiroir], [role=dialog]').first()
  R.poignee = await poignee.count()
  await page.mouse.move(195, 690); await page.mouse.down(); await page.mouse.move(195, 250, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(1500)
  await cap(page, 'ACAL2087_390_tiroir')
  R.liens2 = await page.locator('a[href="/ventes/devis/7"]:visible').count()
  if (R.liens2) {
    const reqs = []; page.on('request', (r) => reqs.push(r.method() + ' ' + r.url().replace(/^https?:\/\/[^/]+/, '').slice(0, 90)))
    await page.locator('a[href="/ventes/devis/7"]:visible').first().click(); await page.waitForTimeout(4000)
    R.url = page.url(); R.reqs = reqs.filter((r) => !/assets/.test(r)); R.debordeX = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
    await cap(page, 'ACAL2087_390_fiche')
  } else {
    await page.goto('/ventes/devis/7'); await page.waitForTimeout(4000); R.directUrl = true; R.debordeX = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth); await cap(page, 'ACAL2087_390_fiche_directe')
  }
  ecrire('ACAL2087d', R)
})
