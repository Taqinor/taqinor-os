import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_t1lib'
test('T5g', async ({ page, context }) => {
  test.setTimeout(300_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = {}
  for (const [cle, id] of [['copie80_hybride_inadapte', 191], ['copie5kW_hybride_convient', 189]]) {
    r[cle] = { id }
    for (const passe of ['ouverture', 'reouverture']) {
      await ouvrir(page, id)
      await page.getByTestId('cal-rail-etapes').getByText('Documents', { exact: true }).click(); await page.waitForTimeout(3000)
      const b = page.getByTestId('cal-bouton-devis')
      await b.scrollIntoViewIfNeeded(); await page.waitForTimeout(500)
      r[cle][passe] = await b.innerText()
      await cap(page, `ACAL2052_${cle}_${passe}`)
    }
  }
  ecrire('ACAL2052', r)
})
