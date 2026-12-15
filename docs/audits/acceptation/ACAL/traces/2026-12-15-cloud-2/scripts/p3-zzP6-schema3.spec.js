import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_e2lib'
test('schema3', async ({ page }) => {
  test.setTimeout(200_000)
  const r = {}
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, '16', '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
  await page.getByTestId('cal-onglet-schema').click(); await page.waitForTimeout(5000)
  await page.mouse.click(1200, 220); await page.waitForTimeout(3000)
  await cap(page, 'ACAL1713_clic_apercu')
  r.dialog = await page.evaluate(() => { const d = document.querySelector('[role=dialog]'); if (!d) return null; const s = d.querySelector('svg'); return { txt: d.innerText.slice(0, 3000), svg: s ? s.textContent : null, w: s && s.getBoundingClientRect().width } })
  await page.keyboard.press('Escape'); await page.waitForTimeout(500)
  await page.getByTestId('cal-rail-etapes').getByRole('button', { name: /Documents/ }).click().catch(e => r.docClickErr = e.message.slice(0, 80)); await page.waitForTimeout(4000)
  await cap(page, 'ACAL1713_documents')
  r.etapeCorps = await page.getByTestId('cal-panneau-etape-corps').first().innerText({ timeout: 5000 }).then(t => t.slice(0, 2500)).catch(() => null)
  r.btns = await page.getByRole('button').evaluateAll(b => b.map(x => (x.getAttribute('data-testid') || '') + '|' + x.innerText.trim()).filter(t => /PDF|Schéma|schema|DXF/i.test(t)))
  ecrire('schema3', r)
})
