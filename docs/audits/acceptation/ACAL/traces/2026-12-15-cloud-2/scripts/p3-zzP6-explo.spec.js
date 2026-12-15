import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_e2lib'
test('explo', async ({ page }) => {
  test.setTimeout(300_000)
  const id = readFileSync(OUT + '/P6-sim-id.txt', 'utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(3000)
  const r = {}
  for (const t of ['materiel-electrique','equipements-electriques','saisies-electriques']) {
    await page.getByTestId('cal-onglet-'+t).click(); await page.waitForTimeout(2500)
    r[t] = await page.getByTestId('cal-panneau-etape').innerText().catch(()=>null)
    r[t+'_sel'] = await page.evaluate(() => [...document.querySelectorAll('[data-testid=cal-panneau-etape] select')].map(e => (e.id||'')+'|'+(e.getAttribute('aria-label')||'')+'|'+[...e.options].map(o=>o.text).join(' ; ')))
    await cap(page, 'explo_'+t)
  }
  ecrire('explo', r)
})
