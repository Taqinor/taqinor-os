import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, rect, cap, ecrire } from './_e2lib'
test('1412b', async ({ page, request }) => {
  test.setTimeout(500_000)
  const r = {}
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const f = rect({ W: 12, H: 8, n: 6, roofType: 'pitched', pitchDeg: 20 })
  const a = await creerCal(request, 'P1412b', (ex) => { const d = f(ex); delete d.poseSurfaces; return d })
  r.cal = a
  r.err = await ouvrir(page, a.id, '?mode=expert'); await page.waitForTimeout(1500)
  const liste = () => page.evaluate(() => document.querySelector('#rp9-areas-list, #rp9-areas')?.innerText ?? null)
  await page.locator('#rp9-add-area').click()
  const box = await page.locator('#rp9-map').boundingBox()
  for (const [dx, dy] of [[60, 60], [380, 60], [380, 300], [60, 300]]) { await page.mouse.click(box.x + dx, box.y + dy); await page.waitForTimeout(400) }
  await page.locator('#rp9-finish').click(); await page.waitForTimeout(1500)
  const pose = page.locator('[data-pose-enregistrer]')
  await page.locator('[data-pose-genre]').selectOption('sol')
  await pose.scrollIntoViewIfNeeded(); await pose.click(); await page.waitForTimeout(1500)
  // Annuler
  await page.locator('[data-pose-annuler]').click(); await page.waitForTimeout(1500)
  r.apresAnnuler = await liste(); r.poseListeAnnuler = await page.locator('[data-pose-liste]').innerText(); r.statutAnnuler = await page.locator('#rp9-status').innerText()
  await cap(page, 'ACAL1412_3_apres_annuler')
  await page.locator('[data-pose-enregistrer]').click(); await page.waitForTimeout(1500)
  r.reListe = await liste()
  // enregistrer le calepinage
  const bouton = page.getByTestId('cal-enregistrer-calepinage').getByRole('button', { name: /Enregistrer le calepinage/ })
  const ecrit = page.waitForResponse((x) => x.request().method() !== 'GET' && new URL(x.url()).pathname.endsWith(`/calepinages/${a.id}/layout/`), { timeout: 60000 })
  await bouton.click(); const w = await ecrit; r.saveStatus = w.status(); await page.waitForTimeout(1500)
  const doc = await (await request.get(`http://127.0.0.1:8002/api/calepinage/calepinages/${a.id}/layout/`)).text().catch(() => '')
  r.err2 = await ouvrir(page, a.id, '?mode=expert'); await page.waitForTimeout(1500)
  r.apresReload = await liste(); r.poseListeReload = await page.locator('[data-pose-liste]').innerText().catch(() => null)
  await cap(page, 'ACAL1412_4_recharge')
  await page.getByTestId('cal-rail-etapes').getByText('Documents', { exact: true }).click(); await page.waitForTimeout(3000)
  await cap(page, 'ACAL1412_5_documents')
  r.surfaces = await page.evaluate(() => document.querySelector('[data-testid=cal-bouton-devis]')?.innerText ?? null)
  r.chiffre = await page.evaluate(() => document.querySelector('[data-testid=cal-devis-ce-qui-est-chiffre]')?.innerText ?? null)
  r.url = page.url()
  ecrire('ACAL1412b', r)
})
