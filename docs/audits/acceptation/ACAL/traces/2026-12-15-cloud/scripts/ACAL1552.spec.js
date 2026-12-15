import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_t1lib'
const mk = (W, H) => { const f = rect({ W, H, n: 0, neededPanels: 5, roofType: 'flat', pitchDeg: 5, pitch: { mode: 'plat' } }); return (ex) => { const d = f(ex); delete d.scene; delete d.poseSurfaces; delete d.optimisation; delete d.setbacksM; return d } }
const entete = (page) => page.getByTestId('cal-coque').innerText().then((t) => (t.match(/(\d+|Aucun) panneaux?( posés?)?[^\n]*/g) || []).slice(0, 3).join(' | ') + ' || ' + (t.match(/Enregistré[^\n]*|Modifications non enregistrées/) || [''])[0])
const lire = (page) => page.evaluate(() => ({
  posesExpert: [...document.querySelectorAll('#rp9-placed, #rp9-need-note, #rp9-need-input')].map((e) => (e.value ?? e.textContent).trim().slice(0, 140)),
  avisSauve: document.querySelector('[data-testid=cal-enregistrer-calepinage]')?.innerText || null,
}))
async function remplir(page) {
  if (!(await page.locator('#rp9-layout-fill').isVisible())) {
    await page.getByText('Déplacer les panneaux').first().scrollIntoViewIfNeeded().catch(() => {})
    await page.getByText('Déplacer les panneaux').first().click()
    await page.waitForTimeout(800)
  }
  await page.getByText('Remplir automatiquement').first().scrollIntoViewIfNeeded().catch(() => {})
  await page.getByText('Remplir automatiquement').first().click({ force: true })
  await page.waitForTimeout(3000)
}
test('ACAL1552', async ({ page, request }) => {
  test.setTimeout(500_000)
  await carteRefusee(page.context()); await amorcer(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  const r = { pas: {} }
  // A. 28 x 12 : Remplir, Enregistrer, recharger
  const a = await creerCal(request, 'T1-1552A', mk(28, 12)); r.A = a
  r.errA = await ouvrir(page, a.id, '?mode=expert')
  await remplir(page); r.pas.A_apresRemplir = { entete: await entete(page), ...(await lire(page)) }; await cap(page, 'ACAL1552_A1_apres_remplir')
  await page.getByTestId('cal-enregistrer-calepinage').getByRole('button').first().click(); await page.waitForTimeout(3000)
  r.pas.A_apresEnreg = { entete: await entete(page) }; await cap(page, 'ACAL1552_A2_apres_enregistrer')
  const lay1 = await (await request.get(`http://127.0.0.1:8001/api/calepinage/calepinages/${a.id}/layout/`).catch(() => null))?.text().catch(() => '')
  r.A_layoutApiCount = (lay1 || '').match(/"count":\s*\d+/g)
  await page.reload(); await page.waitForFunction(() => window.__taqinorRoofBooted === true, null, { timeout: 120000 }); await page.waitForTimeout(5000)
  r.pas.A_rechargé = { entete: await entete(page), ...(await lire(page)) }; await cap(page, 'ACAL1552_A3_recharge')
  r.pas.A_boutonEnreg = await page.getByTestId('cal-enregistrer-calepinage').getByRole('button').count()
  // B. 20 x 12 : Remplir à plusieurs retraits de rive (placement libre, cm)
  const b = await creerCal(request, 'T1-1552B', mk(20, 12)); r.B = b
  await ouvrir(page, b.id, '?mode=expert')
  r.pas.B = {}
  await page.getByText('Déplacer les panneaux').first().scrollIntoViewIfNeeded().catch(() => {})
  await page.getByText('Déplacer les panneaux').first().click(); await page.waitForTimeout(800)
  await page.locator('#rp9-layout-mode-free').scrollIntoViewIfNeeded().catch(() => {})
  await page.locator('#rp9-layout-mode-free').click(); await page.waitForTimeout(1000)
  r.pas.B.retraitDepart = await page.locator('#rp9-free-setback').inputValue().catch(() => 'absent')
  r.pas.B.ecartDepart = await page.locator('#rp9-free-gap').inputValue().catch(() => 'absent')
  for (const cm of ['50', '36', '35', '30', '23', '20']) {
    await page.locator('#rp9-free-setback').scrollIntoViewIfNeeded().catch(() => {})
    await page.locator('#rp9-free-setback').fill(cm); await page.locator('#rp9-free-setback').press('Tab'); await page.waitForTimeout(1200)
    await page.locator('#rp9-layout-fill').scrollIntoViewIfNeeded().catch(() => {}); await page.locator('#rp9-layout-fill').click({ force: true }); await page.waitForTimeout(3000)
    r.pas.B[cm] = (await entete(page)).slice(0, 60)
    if (cm === '36') await cap(page, 'ACAL1552_B1_retrait36cm')
  }
  ecrire('ACAL1552', r)
})
