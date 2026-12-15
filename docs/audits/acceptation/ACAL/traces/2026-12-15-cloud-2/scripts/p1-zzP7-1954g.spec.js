import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
const RE = /1,35|1,50|Passer outre|capacité publiée|Non jugé|Rapport de puissance|ratio|fourchette|ne publie|kWc au plus/i
const TABS = ['equipements-electriques','cheminement-cables','raccordement','verdict-electrique','materiel-electrique','saisies-electriques','decisions-electriques','controle-chaine','schema']
test('1954g', async ({ page }) => {
  test.setTimeout(590_000)
  const id = readFileSync('/home/user/sortie/p1/P7-1954-id.txt','utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id }; r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(1500)
  const rail = (n) => page.getByTestId('cal-rail-etapes').getByText(n, { exact: true })
  const cas = [['A_deye20hyb', 'Onduleur hybride Deye 20kW Triphasé (Deye) · En stock'], ['B_deye15hyb', 'Onduleur hybride Deye 15kW Triphasé (Deye) · En stock'], ['D_deye5hyb', 'Onduleur hybride Deye 5kW Monophasé (Deye) · En stock']]
  for (const [k, lib] of cas) {
    await rail('Électrique').click(); await page.waitForTimeout(1000)
    await page.getByTestId('cal-onglet-materiel-electrique').click(); await page.waitForTimeout(1000)
    const s = page.locator('#acal149-champ-onduleur_produit'); await s.scrollIntoViewIfNeeded(); await s.selectOption({ label: lib }); await page.waitForTimeout(1500)
    await page.getByTestId('cal-enregistrer-calepinage').getByRole('button').first().click().catch(() => {}); await page.waitForTimeout(6000)
    await page.reload(); await page.waitForFunction(() => window.__taqinorRoofBooted, null, { timeout: 120000 }); await page.waitForTimeout(3000)
    r[k] = { entete: await page.getByTestId('cal-coque').innerText().then(t => (t.match(/(\d+|Aucun) panneaux?[^\n]*/g) || [])[0]) }
    await rail('Électrique').click(); await page.waitForTimeout(1000)
    for (const t of TABS) {
      await page.getByTestId('cal-onglet-' + t).click().catch(() => {}); await page.waitForTimeout(1800)
      const tx = await page.evaluate(() => document.body.innerText)
      r[k][t] = [...new Set(tx.split('\n').map(x => x.trim()).filter(l => RE.test(l) && !/^Optimum vivant|MPPT/.test(l)))].map(x => x.slice(0, 240))
      if (t === 'verdict-electrique' || t === 'raccordement') { await page.getByText(/Rapport de puissance|Ratio DC/).first().scrollIntoViewIfNeeded().catch(() => {}); await cap(page, 'ACAL1954g_' + k + '_' + t) }
    }
  }
  ecrire('1954g', r)
})
