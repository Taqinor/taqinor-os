import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_e2lib'
test('schema', async ({ page }) => {
  test.setTimeout(200_000)
  const r = {}
  const err = []; page.on('console', m => { if (m.type() === 'error') err.push(m.text()) })
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, '16', '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
  await page.getByTestId('cal-onglet-decisions-electriques').click(); await page.waitForTimeout(2000)
  const sel = page.getByTestId('acal1550-arret-rapide')
  r.selTag = await sel.evaluate(e => e.tagName + ' disabled=' + e.disabled + ' val=' + e.value).catch(e => 'absent ' + e.message.slice(0, 60))
  const s = sel.locator('select').first()
  const cible = (await sel.evaluate(e => e.tagName)) === 'SELECT' ? sel : s
  r.dis = await cible.isDisabled().catch(() => null)
  if (!r.dis) { await cible.selectOption({ label: 'Oui' }); await page.getByTestId('acal154-enregistrer').click(); await page.waitForTimeout(2500) }
  r.valApres = await cible.inputValue().catch(() => null)
  await cap(page, 'ACAL1551_decision')
  await page.getByTestId('cal-onglet-schema').click(); await page.waitForTimeout(5000)
  r.schemaTxt = await page.evaluate(() => { const e = document.querySelector('[data-testid=csch-ecran]') || document.body; return e.innerText.slice(0, 3000) })
  r.svg = await page.evaluate(() => { const s = document.querySelector('[data-testid=csch-ecran] svg, svg[data-testid*=schema]'); if (!s) return null; const b = s.getBoundingClientRect(); return { w: b.width, h: b.height, txt: s.textContent.slice(0, 1500), SOC1: /SOC1/.test(s.textContent), coupure: /Coupure d.urgence/.test(s.textContent) } })
  r.cartouche = await page.getByTestId('cal-schema-cartouche').innerText().catch(() => null)
  await cap(page, 'ACAL1551_schema')
  const btn = page.getByRole('button', { name: /Télécharger.*PDF|PDF/ }).first()
  r.btn = await btn.count()
  if (r.btn) { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), btn.click()]); await d.saveAs(OUT + '/ACAL1713_planche.pdf'); r.dl = d.suggestedFilename() }
  r.err = err
  ecrire('schema', r)
})
