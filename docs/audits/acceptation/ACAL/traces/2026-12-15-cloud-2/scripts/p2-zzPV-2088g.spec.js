import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, creerCal, rect } from './_e2lib'
test('2088g', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  const c = await creerCal(request, 'PVexist', rect({ W: 12, H: 8, roofType: 'flat', pitchDeg: 0, pitch: { mode: 'degres', degres: 0 }, n: 6, extra: { existant: true } }))
  R.cal = c.id
  await ouvrir(page, c.id, '?mode=expert'); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2500)
  const L = async (re) => (await page.locator('body').innerText()).split('\n').map(l => l.trim()).filter(l => re.test(l)).slice(0, 12)
  const pb = page.getByRole('button', { name: /^Toit en pente/ }).first(); await pb.scrollIntoViewIfNeeded()
  R.avant = { plat: await page.getByRole('button', { name: /^Toit plat/ }).first().getAttribute('aria-pressed'), pente: await pb.getAttribute('aria-pressed'), tab: await L(/^Pan|Zone 1.*\d+ %|existant/i) }
  await cap(page, 'ACAL2088r_574_avant')
  await pb.click(); await page.waitForTimeout(3000)
  R.apres = { plat: await page.getByRole('button', { name: /^Toit plat/ }).first().getAttribute('aria-pressed'), pente: await pb.getAttribute('aria-pressed'), tab: await L(/^Pan|Zone 1.*\d+ %|existant/i) }
  R.msg = await L(/refus|intouch|verrouill|ne peut|impossible|existant/i)
  R.statut = await page.locator('#rp9-status').innerText().catch(() => null)
  await cap(page, 'ACAL2088r_574_apres')
  ecrire('ACAL2088r_g', R)
})
