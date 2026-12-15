import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('2087a', async ({ page }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = { reqs: [] }
  page.on('response', async (r) => { if (/generer-devis/.test(r.url())) R.gen = { st: r.status(), body: (await r.text().catch(()=>'')).slice(0, 600) } })
  page.on('request', (r) => { if (r.method() !== 'GET') R.reqs.push(r.method() + ' ' + r.url().replace(/^https?:\/\/[^/]+/, '').slice(0, 90)) })
  R.err = await ouvrir(page, 34, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3000)
  R.boutons = await page.getByRole('button', { name: /devis/i }).allInnerTexts()
  R.ouvrirDejaLa = await page.getByTestId('cal-devis-ouvrir').count()
  await cap(page, 'ACAL2087_0_resultats')
  await page.getByRole('button', { name: 'Générer le devis' }).last().click(); await page.waitForTimeout(25000)
  await cap(page, 'ACAL2087_0b_apres_generer')
  R.apres = { ouvrir: await page.getByTestId('cal-devis-ouvrir').count(), href: await page.getByTestId('cal-devis-ouvrir').first().getAttribute('href').catch(() => null), btns: await page.getByRole('button').allInnerTexts() }
  ecrire('ACAL2087a', R)
})
