import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
test('c', async ({ page, context }) => {
  test.setTimeout(200_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, 62, '?mode=expert'); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(6000)
  await page.getByRole('tab', { name: 'Batterie', exact: true }).click(); await page.waitForTimeout(3000)
  const d = page.getByText('Détails de la batterie', { exact: true })
  const o = { n: await d.count() }
  if (o.n) { await d.first().click().catch(() => {}); }
  await page.waitForTimeout(800)
  const h = page.getByText('État de charge de la batterie', { exact: true }).first()
  await h.scrollIntoViewIfNeeded(); await page.waitForTimeout(500)
  o.lignes = await page.evaluate(() => { const t = document.body.innerText.split('\n'); const i = t.findIndex(l => /^État de charge de la batterie/.test(l)); return t.slice(Math.max(0, i - 3), i + 3).concat(t.filter(l => /^\d+\/3 (1[5-9]|2\d|[0-9]) h/.test(l)).slice(0, 12)) })
  await cap(page, 'ACAL792-reprise-5-etat-de-charge')
  ecrire('ACAL792rc', o)
})
