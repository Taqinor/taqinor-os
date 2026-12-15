import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, rect, cap, ecrire } from './_e2lib'
test('1501', async ({ page, request }) => {
  test.setTimeout(280_000)
  const r = {}; const cons = []
  page.on('console', m => { if (m.type() === 'error') cons.push(m.text().slice(0, 150)) })
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const f = rect({ W: 10, H: 7, n: 6, roofType: 'flat', pitchDeg: 0 })
  const a = await creerCal(request, 'P1501', (ex) => { const d = f(ex); delete d.poseSurfaces; return d }, { monthly_bill_mad: 1200 })
  r.cal = a
  await ouvrir(page, a.id, ''); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2000)
  await cap(page, 'ACAL1501_1_toit')
  r.vue = await page.evaluate(() => ({ besoin: document.body.innerText.match(/Besoin[^\n]*\n?[^\n]*/)?.[0] }))
  const pas = async (k) => { await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500); r['past_' + k] = await page.locator('#rp9-reco-prod').innerText().catch(() => null); r['stat_' + k] = await page.evaluate(() => document.querySelector('.cal-coque')?.innerText.match(/Production[^\n]*\n[^\n]*/)?.[0]); await cap(page, 'ACAL1501_' + k) }
  await page.getByRole('button', { name: /Ajouter/ }).last().click(); await page.waitForTimeout(500)
  await page.mouse.move(540, 450); await page.mouse.down(); await page.mouse.move(552, 458, { steps: 5 }); await page.mouse.move(566, 470, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(1000)
  const sel = page.locator('#rp9-obs-type'); await sel.selectOption({ label: 'Cheminée' })
  const h = page.locator('#rp9-obs-height'); await h.fill('3'); await h.blur(); await page.waitForTimeout(1000)
  await cap(page, 'ACAL1501_3_cheminee')
  r.cheminee = await page.evaluate(() => [...document.querySelectorAll('[role=listbox] [role=option]')].map(e => e.innerText))
  await pas('4_avant_enreg')
  const bouton = page.getByTestId('cal-enregistrer-calepinage').getByRole('button', { name: /Enregistrer le calepinage/ })
  r.bouton = await bouton.count()
  if (r.bouton) { const w = page.waitForResponse((x) => x.request().method() !== 'GET' && /\/layout\/$/.test(new URL(x.url()).pathname), { timeout: 60000 }); await bouton.click(); r.save = (await w).status(); await page.waitForTimeout(1500) }
  await pas('5_apres_enreg')
  await ouvrir(page, a.id, ''); await page.waitForTimeout(1500)
  await pas('6_recharge')
  await page.waitForTimeout(15000)
  r.t15 = await page.locator('#rp9-reco-prod').innerText().catch(() => null); await cap(page, 'ACAL1501_7_t15')
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(2500)
  r.annee1 = await page.evaluate(() => (document.body.innerText.match(/Année 1[^\n]*(\n[^\n]*){0,4}/) || [null])[0]); await cap(page, 'ACAL1501_8_resultats')
  r.cons = cons; ecrire('ACAL1501', r)
})
