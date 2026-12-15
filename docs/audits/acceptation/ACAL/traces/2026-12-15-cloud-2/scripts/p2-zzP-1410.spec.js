import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire } from './_e2lib'
test('1410', async ({ page, request }) => {
  test.setTimeout(240_000)
  const r = {}; const cons = []
  page.on('console', m => { if (m.type() === 'error') cons.push(m.text().slice(0, 200)) })
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const a = await creerCal(request, 'P1410', () => ({ schemaVersion: 1 }))
  r.cal = a
  const mesure = () => page.evaluate(() => { const f = document.querySelector('#rp9-address'); const s = document.querySelector('#rp9-search'); const b = s && [...s.querySelectorAll('button')].map(x => ({ t: x.innerText, w: x.getBoundingClientRect().width, h: x.getBoundingClientRect().height })); const rr = e => e ? (({ x, y, width, height }) => ({ x, y, width, height }))(e.getBoundingClientRect()) : null; return { champ: rr(f), search: rr(s), vis: s ? getComputedStyle(s).display : null, boutons: b, sansToit: document.querySelector('.cal-coque')?.getAttribute('data-sans-toit'), avance: document.querySelector('.cal-coque')?.getAttribute('data-avance'), bulle: document.body.innerText.match(/Localisez[^\n]*/)?.[0] } })
  r.err = await ouvrir(page, a.id, ''); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2500)
  r.guideVide = await mesure(); await cap(page, 'ACAL1410_1_guide_vide')
  const f = page.locator('#rp9-address')
  if (await f.isVisible().catch(() => false)) { await f.fill('Agadir'); await page.waitForTimeout(300); const b = page.locator('#rp9-search button').first(); r.btn = await b.innerText().catch(() => null); await b.click().catch(e => r.clicErr = String(e).slice(0, 150)); await page.waitForTimeout(3000); r.apresLocaliser = await page.evaluate(() => ({ status: document.querySelector('#rp9-status')?.innerText, val: document.querySelector('#rp9-address')?.value })); await cap(page, 'ACAL1410_2_apres_localiser') }
  await page.getByTestId('cal-barre-mode') .count().then(n => r.nbBarreMode = n)
  await page.getByRole('button', { name: 'Expert', exact: true }).click().catch(e => r.expErr = String(e).slice(0, 100)); await page.waitForTimeout(1500)
  r.expert = await mesure(); await cap(page, 'ACAL1410_3_expert')
  r.cons = cons
  ecrire('ACAL1410', r)
})
