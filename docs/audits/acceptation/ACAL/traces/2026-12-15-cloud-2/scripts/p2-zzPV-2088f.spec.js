import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('2088f', async ({ page }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  await ouvrir(page, 45, '?mode=expert'); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2500)
  const L = async (re) => (await page.locator('body').innerText()).split('\n').map(l => l.trim()).filter(l => re.test(l)).slice(0, 12)
  const cands = page.getByText(/^Zone 3 · Existant/); R.nc = await cands.count()
  R.essais = []
  for (let i = 0; i < R.nc; i++) { await cands.nth(i).scrollIntoViewIfNeeded().catch(()=>{}); await cands.nth(i).click({ timeout: 3000 }).catch(()=>{}); await page.waitForTimeout(1000)
    const pb = page.getByRole('button', { name: /^Toit en pente/ }).first(); R.essais.push({ i, pente: await pb.getAttribute('aria-pressed') }) }
  R.actif = await L(/actif|Pan existant|existant/i)
  const plat = page.getByRole('button', { name: /^Toit plat/ }).first(); await plat.scrollIntoViewIfNeeded()
  R.avant = { plat: await plat.getAttribute('aria-pressed'), pente: await page.getByRole('button', { name: /^Toit en pente/ }).first().getAttribute('aria-pressed') }
  await cap(page, 'ACAL2088r_574_avant')
  await plat.click(); await page.waitForTimeout(2500)
  R.apres = { plat: await plat.getAttribute('aria-pressed'), pente: await page.getByRole('button', { name: /^Toit en pente/ }).first().getAttribute('aria-pressed') }
  R.msg = await L(/refus|existant|intouch|verrouill|ne peut|impossible/i)
  R.tab = (await page.locator('tr').allInnerTexts()).map(t => t.replace(/\s+/g, ' ').trim()).filter(t => /^Zone 3/.test(t))
  await cap(page, 'ACAL2088r_574_apres')
  ecrire('ACAL2088r_f', R)
})
