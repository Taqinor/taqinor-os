import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, rect, ouvrir, cap, ecrire } from './_e2lib'
test('1917', async ({ page, request }) => {
  test.setTimeout(500_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  const f = rect({ W: 14, H: 9, n: 11, neededPanels: 11, roofType: 'flat', pitchDeg: 5, pitch: { mode: 'plat' } })
  const a = await creerCal(request, 'P4-1917', (ex) => { const d = f(ex); delete d.scene; delete d.poseSurfaces; return d }); R.cal = a
  const lire = async (nom) => {
    const o = { sous: await page.getByTestId('cal-projet-sous-titre').innerText() }
    for (const t of ['cal-panneaux-option-facture', 'cal-panneaux-option-max']) { const e = page.getByTestId(t); o[t] = (await e.count()) ? (await e.first().innerText()).replace(/\s+/g, ' ') : null; o[t + '_sel'] = (await e.count()) ? await e.first().getAttribute('aria-pressed') ?? await e.first().getAttribute('aria-checked') ?? await e.first().getAttribute('data-state') : null }
    return o
  }
  R.err = await ouvrir(page, a.id, '?mode=guide'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500)
  R.ouverture = await lire(); await cap(page, 'ACAL1917_1_ouverture')
  await page.getByTestId('cal-panneaux-option-max').first().click(); await page.waitForTimeout(3000)
  R.apresChoixMax = await lire(); await cap(page, 'ACAL1917_2_apres_choix_le_plus')
  await page.getByTestId('cal-enregistrer-calepinage').click(); await page.waitForTimeout(3000)
  await ouvrir(page, a.id, '?mode=guide'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500)
  R.rechargeMax = await lire(); await cap(page, 'ACAL1917_3_recharge_le_plus')
  ecrire('ACAL1917', R)
})
