import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, creerCal, rect } from './_e2lib'
test('2088a', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  const c = await creerCal(request, 'PVplat', rect({ W: 3, H: 1.5, roofType: 'flat', pitchDeg: 0, pitch: { mode: 'degres', degres: 0 }, n: 0, neededPanels: 2 }))
  R.cal = c.id
  R.err = await ouvrir(page, c.id, '?mode=expert'); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2500)
  const txt = async () => (await page.locator('body').innerText()).split('\n').filter((l) => /retrait|Aucun module|obstacle|Comparer|Couvre|Densité|Est-Ouest dos/i.test(l)).map(l=>l.trim()).slice(0, 25)
  R.avant = await txt(); await cap(page, 'ACAL2088r_549_avant')
  for (const l of ['Retrait latéral (m)', 'Retrait d’extrémité (m)', 'Retrait d’acrotère (m)', 'Retrait de joint (m)']) {
    const ch = page.getByLabel(l).first(); R['v_' + l] = await ch.inputValue().catch(() => null)
  }
  for (const l of ['Retrait latéral (m)', 'Retrait d’extrémité (m)', 'Retrait d’acrotère (m)']) {
    const ch = page.getByLabel(l).first(); await ch.scrollIntoViewIfNeeded(); await ch.fill('0.8'); await ch.blur(); await page.waitForTimeout(1500)
  }
  await page.waitForTimeout(3000)
  R.apres = await txt(); await cap(page, 'ACAL2088r_549_apres')
  ecrire('ACAL2088r_549', R)
})
