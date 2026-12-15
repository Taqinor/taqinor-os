import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_e2lib'
test('schema2', async ({ page }) => {
  test.setTimeout(200_000)
  const r = {}
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, '16', '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
  await page.getByTestId('cal-onglet-schema').click(); await page.waitForTimeout(5000)
  const ec = page.getByTestId('csch-ecran'); r.ec = await ec.count()
  if (r.ec) { await ec.first().click().catch(() => {}); await page.waitForTimeout(3000) }
  await cap(page, 'ACAL1713_vue_agrandie')
  r.dialog = await page.evaluate(() => { const d = document.querySelector('[role=dialog]'); if (!d) return null; const s = d.querySelector('svg'); return { txt: d.innerText.slice(0, 2500), svg: s ? s.textContent.slice(0, 3000) : null, w: s && s.getBoundingClientRect().width } })
  await page.keyboard.press('Escape')
  await page.getByTestId('cal-rail-etapes').getByText('Documents', { exact: true }).click(); await page.waitForTimeout(3500)
  r.docs = await page.locator('body').innerText().then(t => t.slice(0, 2500))
  r.btns = await page.getByRole('button').evaluateAll(b => b.map(x => x.innerText.trim()).filter(t => /PDF|DXF|Schéma|Télécharger/.test(t)))
  await cap(page, 'ACAL1713_documents')
  ecrire('schema2', r)
})
