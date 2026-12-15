import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_t1lib'
const mk = (W, H) => { const f = rect({ W, H, n: 0, neededPanels: 5, roofType: 'flat', pitchDeg: 5, pitch: { mode: 'plat' } }); return (ex) => { const d = f(ex); delete d.scene; delete d.poseSurfaces; delete d.optimisation; delete d.setbacksM; return d } }
const entete = (page) => page.getByTestId('cal-coque').innerText().then((t) => (t.match(/(\d+|Aucun) panneaux?( posés?)?[^\n]*/g) || []).slice(0, 2).join(' | ') + ' || ' + (t.match(/Enregistré[^\n]*|Modifications non enregistrées/) || [''])[0])
const nb = (page) => page.getByTestId('cal-coque').innerText().then((t) => (t.match(/(\d+) panneaux?/) || [])[1])
async function remplir(page) {
  if (!(await page.locator('#rp9-layout-fill').isVisible())) { await page.getByText('Déplacer les panneaux').first().click(); await page.waitForTimeout(800) }
  await page.locator('#rp9-layout-fill').scrollIntoViewIfNeeded().catch(() => {})
  await page.getByText('Remplir automatiquement').first().click({ force: true }); await page.waitForTimeout(3500)
}
test('ACAL1552bis', async ({ page, request }) => {
  test.setTimeout(500_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { reprise: {} }; const R = r.reprise
  const b = await creerCal(request, 'T1bis-1552', mk(20, 12)); R.cal = b
  await ouvrir(page, b.id, '?mode=expert')
  const tilt = page.locator('#rp9-tilt-range'); await tilt.scrollIntoViewIfNeeded().catch(() => {})
  R.inclinaisonDepart = await page.locator('#rp9-tilt-value').textContent()
  await tilt.fill('5'); await page.waitForTimeout(1500)
  R.inclinaisonApres = await page.locator('#rp9-tilt-value').textContent()
  await cap(page, 'ACAL1552bis_0_inclinaison5')
  R.pas = {}
  for (const m of ['0.36', '0.3']) {
    for (const i of ['#rp9-setback-lateral', '#rp9-setback-extremity', '#rp9-setback-parapet']) { await page.locator(i).scrollIntoViewIfNeeded().catch(() => {}); await page.locator(i).fill(m); await page.locator(i).press('Tab'); await page.waitForTimeout(500) }
    R.pas['retraits_' + m] = await Promise.all(['#rp9-setback-lateral', '#rp9-setback-extremity', '#rp9-setback-parapet'].map((i) => page.locator(i).inputValue()))
    R.pas['tilt_' + m] = await page.locator('#rp9-tilt-value').textContent()
    await remplir(page)
    R.pas['apresRemplir_' + m] = await entete(page); await cap(page, 'ACAL1552bis_remplir_' + m.replace('.', ''))
    if (m === '0.36') {
      R.nombre036 = await nb(page)
      await page.getByTestId('cal-enregistrer-calepinage').getByRole('button').first().click(); await page.waitForTimeout(3000)
      await page.reload(); await page.waitForFunction(() => window.__taqinorRoofBooted === true, null, { timeout: 120000 }); await page.waitForTimeout(5000)
      R.apresRechargement036 = await entete(page); R.tiltApresRecharg = await page.locator('#rp9-tilt-value').textContent().catch(() => 'absent'); await cap(page, 'ACAL1552bis_recharge_036')
    }
  }
  ecrire('ACAL1552bis', r)
})
