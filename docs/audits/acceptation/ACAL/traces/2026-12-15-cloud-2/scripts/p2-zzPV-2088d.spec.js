import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('2088d', async ({ page }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  await ouvrir(page, 45, '?mode=expert'); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2500)
  const app = page.getByRole('button', { name: 'Appliquer ces réglages à…' })
  R.nb = await app.count()
  const etat = async () => (await page.evaluate(() => document.body.innerText)).split('\n').map(l => l.trim()).filter(l => /Pan [ABC]|TYPE DE TOIT|plat|pente/i.test(l)).slice(0, 30)
  R.avant = await etat()
  await app.nth(0).scrollIntoViewIfNeeded(); await cap(page, 'ACAL2088r_554_ligne')
  await app.nth(0).click(); await page.waitForTimeout(1500)
  await cap(page, 'ACAL2088r_554_dialogue')
  R.dialogue = (await page.locator('[role=dialog], [role=alertdialog], [class*=popover], [class*=modal]').allInnerTexts()).map(t => t.replace(/\s+/g, ' ').slice(0, 600))
  R.cases = await page.getByRole('checkbox').evaluateAll(els => els.map(e => ({ l: (e.closest('label') || e.parentElement).innerText.replace(/\s+/g, ' ').slice(0, 80), c: e.checked })))
  ecrire('ACAL2088r_d', R)
})
