import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, creerCal, rect, ouvrir, cap, ecrire, OUT } from './_e2lib'
test('P6 prep 1602', async ({ page, request }) => {
  test.setTimeout(300_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const f = rect({ W: 12, H: 8, n: 13, roofType: 'pitched', pitchDeg: 22 })
  const { id, lead } = await creerCal(request, 'P6-res', f, { ville: 'Casablanca' })
  writeFileSync(OUT + '/P6-res-id.txt', String(id))
  const r = { id, lead }
  r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
  await page.getByTestId('cal-onglet-materiel-electrique').click(); await page.waitForTimeout(2000)
  await page.locator('#acal149-champ-module_produit').selectOption({ label: 'Panneau Jinko 710W (Jinko) · En stock' }); await page.waitForTimeout(1500)
  await page.locator('#acal149-champ-onduleur_produit').selectOption({ label: 'Onduleur hybride Deye 5kW Monophasé (Deye) · En stock' }); await page.waitForTimeout(2500)
  await page.getByTestId('acal149-enregistrer').click(); await page.waitForTimeout(3000)
  await page.getByTestId('cal-enregistrer-calepinage').getByRole('button').first().click().catch(() => {}); await page.waitForTimeout(2500)
  r.entete = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/\d+ panneaux?[^\n]*/g) || []).slice(0, 2))
  await cap(page, 'P6res_materiel')
  for (const t of ['equipements-electriques', 'raccordement', 'verdict-electrique']) {
    await page.getByTestId('cal-onglet-' + t).click(); await page.waitForTimeout(2500)
    r[t] = await page.evaluate(() => (document.querySelector('[data-testid=cal-panneau-etape]')?.innerText || '').split('\n').filter(l => /cha[iî]ne|réserve|raccord|module/i.test(l)).slice(0, 25))
    await cap(page, 'P6res_' + t)
  }
  ecrire('P6prep1602', r)
})
