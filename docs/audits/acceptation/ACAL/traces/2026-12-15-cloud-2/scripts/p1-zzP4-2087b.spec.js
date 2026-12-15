import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('2087b', async ({ page }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page)
  const R = { v: {} }
  for (const [nom, w, h] of [['1440', 1440, 900], ['390', 390, 844]]) {
    await page.setViewportSize({ width: w, height: h })
    const reqs = []
    const f = (r) => reqs.push(r.method() + ' ' + r.url().replace(/^https?:\/\/[^/]+/, '').slice(0, 110))
    await ouvrir(page, 34, '?mode=expert'); await page.waitForTimeout(1500)
    await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3000)
    const lien = page.locator('a[href="/ventes/devis/7"]:visible').first()
    R.v[nom] = { lienCount: await page.locator('a[href="/ventes/devis/7"]:visible').count() }
    if (!R.v[nom].lienCount) { await cap(page, `ACAL2087_${nom}_pas_de_lien`); continue }
    R.v[nom].href = await lien.getAttribute('href')
    page.on('request', f)
    await lien.scrollIntoViewIfNeeded(); await lien.click(); await page.waitForTimeout(5000)
    page.off('request', f)
    R.v[nom].url = page.url()
    R.v[nom].reqs = reqs.filter((r) => /ventes|saved|vues|views/i.test(r))
    R.v[nom].texte = (await page.locator('main, body').first().innerText()).replace(/\s+/g, ' ').slice(0, 1200)
    R.v[nom].debordeX = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
    await cap(page, `ACAL2087_${nom}_fiche`)
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/ventes/devis/999999'); await page.waitForTimeout(4000)
  R.introuvable = (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 400)
  await cap(page, 'ACAL2087_999999')
  ecrire('ACAL2087b', R)
})
