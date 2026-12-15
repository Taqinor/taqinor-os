import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_e2lib'
const OUTS = process.env.SORTIE
async function sim(page, id, tag, R) {
  R.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(2500)
  await page.getByRole('button', { name: 'Lancer la simulation' }).first().click()
  for (let i = 0; i < 30; i++) { await page.waitForTimeout(8000); const t = await page.evaluate(() => document.body.innerText); if (!/Simulation en cours|Calcul en cours|Lancer la simulation/.test(t)) break }
  await page.waitForTimeout(3000)
  const lire = () => page.evaluate(() => ({ lignes: document.body.innerText.split('\n').filter((l) => /borne haute|plafond|non renseign|Parmi elles|Elles bloquent|non compt|PERTES TOTALES|P50/i.test(l)).slice(0, 30), mention: document.querySelector('[data-testid=acal52-mention]')?.innerText ?? null, socle: [...document.querySelectorAll('[data-testid=acal52-socle-manquant] li')].map(e=>e.innerText), tids: [...document.querySelectorAll('[data-testid]')].map((e) => e.getAttribute('data-testid')).filter((t) => /acal52|incompl|plafond|borne/i.test(t)) }))
  await cap(page, `ACAL2037r_${tag}_1_production`); R.production = await lire()
  await page.getByTestId('cal-onglet-pertes').click(); await page.waitForTimeout(3000)
  await cap(page, `ACAL2037r_${tag}_2_pertes`); R.pertes = await lire()
  R.onglets = await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].map((e) => e.innerText + '|' + (e.dataset.testid || '')))
}
test('2037 incomplet', async ({ page, request }) => {
  test.setTimeout(550_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  const f = rect({ W: 14, H: 9, n: 11, neededPanels: 11, roofType: 'flat', pitchDeg: 5, pitch: { mode: 'plat' }, lat: 33.57, lng: -7.59 })
  R.cal = await creerCal(request, 'PV-2037i', (ex) => { const d = f(ex); delete d.scene; delete d.poseSurfaces; return d })
  await sim(page, R.cal.id, 'incomplet', R)
  ecrire('ACAL2037r_incomplet', R)
})
