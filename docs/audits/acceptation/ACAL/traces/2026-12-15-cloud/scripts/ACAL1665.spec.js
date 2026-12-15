import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_t1lib'
test('ACAL1665', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page)
  const f = rect({ W: 22, H: 30, n: 13, neededPanels: 400 })
  const { id } = await creerCal(request, 'T2-1665', (ex) => { const d = f(ex); delete d.poseSurfaces; return d })
  await page.setViewportSize({ width: 1440, height: 900 })
  const err = await ouvrir(page, id); await page.waitForTimeout(1500)
  const r = { id, err, vues: {} }
  const lire = () => page.evaluate(() => { const t = document.querySelector('[data-testid=cal-coque]').innerText; const lignes = t.split('\n').filter(l => /posés|cible|nécessaires|400|le plus/i.test(l)); return { lignes, champ: [...document.querySelectorAll('input')].filter(i => /panneaux à poser|nécessaires/i.test((i.closest('label')?.innerText || '') + i.id)).map(i => ({ v: i.value, ph: i.placeholder })), carte: document.querySelector('[data-testid=acal-cible-estimee]')?.innerText, cibleTid: document.querySelector('[data-testid=cal-cible-panneaux]')?.innerText } })
  r.vues.guideToit = await lire()
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2000)
  r.vues.guidePanneaux = await lire(); await cap(page, 'ACAL1665_1_guide_panneaux')
  await page.getByRole('button', { name: 'Expert', exact: true }).click(); await page.waitForTimeout(2500)
  r.vues.expertPanneaux = await lire(); await cap(page, 'ACAL1665_2_expert_panneaux')
  for (const e of ['Toit', 'Électrique', 'Résultats']) { await page.getByTestId('cal-rail-etapes').getByText(e, { exact: true }).click(); await page.waitForTimeout(2000); r.vues['expert' + e] = await lire(); await cap(page, 'ACAL1665_3_expert_' + e) }
  ecrire('ACAL1665', r)
})
