import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_e2lib'
test('P6 prep B', async ({ page }) => {
  test.setTimeout(300_000)
  const id = readFileSync(OUT + '/P6-sim-id.txt', 'utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
  await page.getByTestId('cal-onglet-materiel-electrique').click(); await page.waitForTimeout(2000)
  const r = {}
  const m = page.locator('#acal149-champ-module_produit'); await m.selectOption({ label: 'Panneau Jinko 710W (Jinko) · En stock' }); await page.waitForTimeout(1500)
  const o = page.locator('#acal149-champ-onduleur_produit'); await o.selectOption({ label: 'Onduleur réseau Huawei 10kW Triphasé (Huawei) · En stock' }); await page.waitForTimeout(3000)
  r.btns = await page.evaluate(() => [...document.querySelectorAll('[data-testid^=acal149] , button')].filter(e=>e.offsetParent && /enregistr|valider|appliquer/i.test(e.innerText||'')).map(e => (e.dataset.testid||'')+'|'+e.innerText.trim().slice(0,60)))
  await page.getByTestId('acal149-enregistrer').click(); await page.waitForTimeout(3000); await cap(page, 'P6prep_materiel')
  await page.getByTestId('cal-enregistrer-calepinage').getByRole('button').first().click().catch(() => {}); await page.waitForTimeout(3000)
  r.statut = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/Enregistré[^\n]*|Modifications non enregistrées/) || [''])[0])
  ecrire('P6prepB', r)
})
