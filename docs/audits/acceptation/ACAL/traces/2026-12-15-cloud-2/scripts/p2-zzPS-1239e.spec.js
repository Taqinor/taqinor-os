import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, CAL, OUT } from './_e2lib'
import { API_DJANGO } from '../helpers'
const lignes = (page) => page.evaluate(() => document.body.innerText.split('\n').filter(l => /Année 1|Aucun devis|MAD\/an|Moteur du devis|issue du devis|kWh\/an/i.test(l)))
test('1239re', async ({ page, request }) => {
  test.setTimeout(500_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = {}
  await ouvrir(page, 39, '?mode=expert'); await page.waitForTimeout(8000)
  for (const tag of ['t0', 't1']) {
    if (tag === 't1') { await page.waitForTimeout(60000); await page.reload(); await page.waitForTimeout(8000) }
    await page.getByTestId('cal-etape-resultats').click(); await page.waitForTimeout(1500)
    await page.getByRole('tab', { name: 'Économie', exact: true }).click(); await page.waitForTimeout(3000)
    r[tag + '_lignes'] = await lignes(page)
    const el = page.getByText(/Année 1 ~/).first()
    if (await el.count()) { await el.scrollIntoViewIfNeeded(); await el.screenshot({ path: `${OUT}/captures/ACAL1239r_${tag}_chiffre_bandeau.png` }) }
    const bl = page.getByText(/Moteur du devis/).first()
    if (await bl.count()) { await bl.scrollIntoViewIfNeeded(); await bl.locator('xpath=ancestor::*[self::section or self::div][2]').screenshot({ path: `${OUT}/captures/ACAL1239r_${tag}_moteur.png` }).catch(()=>{}) }
    await cap(page, `ACAL1239r_${tag}_economie`)
    const ctx = (await (await request.get(`${CAL}/calepinages/39/design-context/`)).json()).chiffrage
    r[tag + '_api'] = { eco: ctx.economie_annee1_mad, kwh: ctx.production_annuelle_kwh }
    ecrire('ACAL1239r_e', r)
  }
  const p = await request.get(`${API_DJANGO}/ventes/devis/15/proposal/`, { timeout: 300000 })
  r.pdfStatus = p.status(); writeFileSync(`${OUT}/ACAL1239r_devis15.pdf`, await p.body())
  ecrire('ACAL1239r_e', r)
})
