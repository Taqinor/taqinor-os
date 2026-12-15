import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
test('1833d', async ({ page, context }) => {
  test.setTimeout(300_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  await ouvrir(page, 31); await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(5000)
  const rel = page.getByRole('button', { name: /Relancer/ }); if (await rel.count()) await rel.first().click()
  for (let i = 0; i < 20; i++) { await page.waitForTimeout(8000); const t = await page.evaluate(() => document.body.innerText); if (!/Simulation en cours|Calcul en cours|Calcul à refaire/.test(t)) break }
  await page.waitForTimeout(3000)
  await cap(page, 'ACAL1833d-1-haut')
  const sc = async (re, nom) => { const e = page.getByText(re).first(); R[nom] = await e.count(); if (R[nom]) { await e.scrollIntoViewIfNeeded(); await page.waitForTimeout(600); R[nom + 'box'] = await e.boundingBox() } }
  await sc(/Années basses/, 'annees'); await cap(page, 'ACAL1833d-2-annees-basses')
  await sc(/Indice de performance/, 'ip'); await cap(page, 'ACAL1833d-3-indice')
  await sc(/Voir les valeurs/, 'voir'); await cap(page, 'ACAL1833d-4-voir-valeurs')
  R.sur = await page.getByText('Ce qui est déjà sûr').first().locator('xpath=ancestor::*[2]').innerText().catch(() => null)
  R.raccord = await page.getByText('Raccordement', { exact: true }).count()
  ecrire('ACAL1833d', R)
})
