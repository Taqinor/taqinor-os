import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('dec', async ({ page }) => {
  test.setTimeout(150_000)
  const r = {}
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const urls = []; page.on('response', x => { if (/schema|decision|protection|norme/.test(x.url())) urls.push(x.request().method() + ' ' + x.status() + ' ' + x.url().slice(-80)) })
  await ouvrir(page, '16', '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
  await page.getByTestId('cal-onglet-decisions-electriques').click(); await page.waitForTimeout(2500)
  r.val = await page.getByTestId('acal1550-arret-rapide').locator('select').inputValue().catch(async () => await page.getByTestId('acal1550-arret-rapide').inputValue())
  r.txt = await page.getByTestId('acal1550-arret-rapide').evaluate(e => e.closest('section,div').parentElement.innerText.slice(0, 600))
  await cap(page, 'ACAL1551_decision_relue')
  await page.getByTestId('cal-onglet-schema').click(); await page.waitForTimeout(4000)
  r.sch = await page.getByTestId('csch-ecran').count()
  r.bandeauPanneau = await page.locator('body').evaluate(() => (document.body.innerText.match(/[^\n]*(SOC1|non dessiné|arrêt rapide|Coupure d.urgence)[^\n]*/gi) || []))
  r.urls = urls
  ecrire('dec', r)
})
