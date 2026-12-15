import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
const RE = /1,35|1,50|Passer outre|capacité publiée|Non jugé|Rapport de puissance|Ratio DC|fourchette|ne publie|kWc au plus|Puissance des panneaux face|Alertes non bloquantes/i
const TABS = ['equipements-electriques','raccordement','verdict-electrique','materiel-electrique','controle-chaine']
test('1954', async ({ page }) => {
  test.setTimeout(500_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  const rail = (n) => page.getByTestId('cal-rail-etapes').getByText(n, { exact: true })
  const lines = async () => { const tx = await page.evaluate(() => document.body.innerText); return [...new Set(tx.split('\n').map(x => x.trim()).filter(l => RE.test(l)))].map(x => x.slice(0, 260)) }
  for (const [k, id] of [['in_cap_28kWc_deye20', 69], ['hors_cap_46kWc_deye20', 70]]) {
    await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
    R[k] = { entete: await page.getByTestId('cal-coque').innerText().then(t => (t.match(/\d+ panneaux[^\n]*/) || [])[0]) }
    await rail('Électrique').click(); await page.waitForTimeout(1500)
    for (const t of TABS) {
      await page.getByTestId('cal-onglet-' + t).click().catch(() => {}); await page.waitForTimeout(1800)
      R[k][t] = await lines()
      if (t === 'verdict-electrique' || t === 'raccordement') { await page.getByText(/Rapport de puissance|Ratio DC|Puissance des panneaux face/).first().scrollIntoViewIfNeeded().catch(() => {}); await cap(page, 'ACAL1954r_' + k + '_' + t) }
    }
    await rail('Résultats').click(); await page.waitForTimeout(3000); R[k].resultats = await lines()
    await cap(page, 'ACAL1954r_' + k + '_resultats')
  }
  ecrire('PW1954', R)
})
