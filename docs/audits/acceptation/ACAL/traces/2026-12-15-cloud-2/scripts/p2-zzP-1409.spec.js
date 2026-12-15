import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, rect, cap, ecrire } from './_e2lib'
test('1409', async ({ page, request }) => {
  test.setTimeout(300_000)
  const r = {}
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const f = rect({ W: 12, H: 8, n: 6, roofType: 'pitched', pitchDeg: 20 })
  const a = await creerCal(request, 'P1409', (ex) => { const d = f(ex); delete d.poseSurfaces; d.obstacles = []; return d })
  r.cal = a
  r.err = await ouvrir(page, a.id, ''); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2500)
  await cap(page, 'ACAL1409_1_toit_avant')
  const section = () => page.evaluate(() => { const d = [...document.querySelectorAll('details, section')].find(x => /Obstacles/.test(x.innerText) && x.innerText.length < 800); return { texte: d?.innerText ?? null, lignes: [...document.querySelectorAll('#rp9-objets-site [data-objet]')].map(b => b.innerText) } })
  r.avant = await section()
  const cx = 566, cy = 444
  for (const [i, [dx0, dy0]] of [[-90, -50], [40, 30]].entries()) {
    await page.getByRole('button', { name: /Ajouter/ }).last().click(); await page.waitForTimeout(500)
    await page.mouse.move(cx + dx0, cy + dy0); await page.mouse.down(); await page.mouse.move(cx + dx0 + 20, cy + dy0 + 14, { steps: 5 }); await page.mouse.move(cx + dx0 + 45, cy + dy0 + 30, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(1000)
    const sel = page.locator('#rp9-obs-type'); if (await sel.count() && await sel.isVisible().catch(() => false)) { r['typeOpts' + i] = await sel.locator('option').allInnerTexts(); await sel.selectOption({ label: i === 0 ? 'Cheminée' : 'Lanterneau' }); const h = page.locator('#rp9-obs-height'); await h.fill(i === 0 ? '1,2' : '0,9'); await h.blur(); await page.waitForTimeout(800) }
    r['carte' + i] = await page.evaluate(() => document.querySelector('#rp9-obs-edit')?.innerText ?? null)
    r['apres' + i] = await section()
    await cap(page, `ACAL1409_2_obstacle${i + 1}`)
  }
  r.hauteurVisible = await page.locator('#rp9-obs-height').isVisible().catch(() => null)
  r.apresPose = await section()
  const bouton = page.getByTestId('cal-enregistrer-calepinage').getByRole('button', { name: /Enregistrer le calepinage/ })
  r.boutonEnreg = await bouton.count()
  if (r.boutonEnreg) { const w = page.waitForResponse((x) => x.request().method() !== 'GET' && new URL(x.url()).pathname.endsWith(`/calepinages/${a.id}/layout/`), { timeout: 60000 }); await bouton.click(); r.save = (await w).status(); await page.waitForTimeout(1500) }
  await cap(page, 'ACAL1409_3_apres_enregistrer')
  r.err2 = await ouvrir(page, a.id, ''); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2500)
  r.apresRecharge = await section(); r.pans = await page.evaluate(() => document.body.innerText.match(/Pans\s*\n?\s*\d+/)?.[0])
  await cap(page, 'ACAL1409_4_recharge')
  const lig = page.locator('[role=listbox][aria-label="Obstacles du toit"] [role=option]'); r.nLig = await lig.count()
  if (r.nLig > 1) { await lig.nth(1).click(); await page.waitForTimeout(800); r.apresClic = await page.evaluate(() => ({ sel: [...document.querySelectorAll('[role=option][aria-selected=true]')].map(e => e.innerText), carte: document.querySelector('#rp9-obs-edit')?.hidden === false ? document.querySelector('#rp9-obs-edit').innerText.slice(0, 80) : null })); await cap(page, 'ACAL1409_5_clic_ligne') }
  ecrire('ACAL1409', r)
})
