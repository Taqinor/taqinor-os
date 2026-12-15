import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_e1lib'
test('T6 prep C', async ({ page }) => {
  test.setTimeout(450_000)
  const id = readFileSync(OUT + '/pile2-cal-simule.txt', 'utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id }
  await page.goto(`/calepinage/${id}?onglet=horizon&mode=expert`); await page.waitForFunction(() => window.__taqinorRoofBooted === true, null, { timeout: 120000 }); await page.waitForTimeout(3000)
  await page.getByRole('button', { name: 'Récupérer depuis PVGIS' }).click(); await page.waitForTimeout(5000)
  r.apresPvgis = await page.getByTestId('cal-horizon').innerText().then(t => t.slice(0, 1800))
  await cap(page, 'zze1p4_T6prep_7_horizon_pvgis')
  await page.getByRole('button', { name: 'Enregistrer le profil' }).click(); await page.waitForTimeout(3000)
  r.statuts = await page.evaluate(() => [...document.querySelectorAll('[role=status],[role=alert]')].map(e => e.innerText.trim()).filter(Boolean))
  await cap(page, 'zze1p4_T6prep_8_horizon_enregistre')
  ecrire('zze1p4_T6prepC', r)
})
