import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_t1lib'
const etape = (page, nom) => page.getByTestId('cal-rail-etapes').getByText(nom, { exact: true }).click().then(() => page.waitForTimeout(1500))
const lire = (page) => page.evaluate(() => ({ etape: document.querySelector('[data-testid=cal-coque]')?.dataset.etape, mode: document.querySelector('[data-testid=cal-coque]')?.dataset.cadre, titre: document.querySelector('[data-testid=cal-onglet-panneau]')?.innerText.slice(0, 60), compteurBarre: document.querySelector('[data-testid=cal-coque]')?.innerText.match(/\d+ panneaux[^\n]*/)?.[0] }))
test('ACAL1945', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page)
  const { id } = await creerCal(request, 'T1-1945', rect({ W: 20, H: 12, n: 5 }))
  await page.setViewportSize({ width: 1440, height: 900 })
  const err = await ouvrir(page, id)
  const r = { id, err, pas: {} }
  await etape(page, 'Panneaux'); r.pas.panneaux1 = await lire(page); await cap(page, 'ACAL1945_1_panneaux')
  await etape(page, 'Toit'); r.pas.toit = await lire(page); await cap(page, 'ACAL1945_2_toit')
  await etape(page, 'Panneaux'); r.pas.panneaux2 = await lire(page); await cap(page, 'ACAL1945_3_panneaux_retour')
  await etape(page, 'Toit'); await cap(page, 'ACAL1945_4_toit_2e')
  await page.reload(); await page.waitForFunction(() => window.__taqinorRoofBooted === true, null, { timeout: 120000 }); await page.waitForTimeout(3000)
  await etape(page, 'Toit'); r.pas.toitRecharge = await lire(page); await cap(page, 'ACAL1945_5_toit_rechargé')
  ecrire('ACAL1945', r)
})
