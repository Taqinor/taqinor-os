import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect, CAL } from './_t1lib'
const lire = (page) => page.evaluate(() => {
  const t = document.querySelector('[data-testid=cal-coque]')?.innerText || ''
  return { panneaux: t.match(/\d+\s+panneaux[^\n]*/g), kwc: t.match(/[\d,.]+\s*kWc/g), recalc: t.match(/[^\n]*recalcul[^\n]*/gi), rp9: document.querySelector('#rp9-status')?.innerText, enreg: [...document.querySelectorAll('button')].filter(b=>/Enregistrer/.test(b.innerText)&&b.getBoundingClientRect().width>0).map(b=>b.innerText.trim()+(b.disabled?' [désactivé]':'')) }
})
test('ACAL1330', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page)
  const { id } = await creerCal(request, 'T2-1330', ((f) => (ex) => { const d = f(ex); delete d.poseSurfaces; return d })(rect({ W: 22, H: 30, n: 60 })))
  const r = { id, pas: {} }
  const doc = async () => { const l = await (await request.get(`${CAL}/calepinages/${id}/layout/`)).json(); return { emp: l.empreinte_document, n: l.roof_layout?.zones?.[0]?.geometry?.panels?.length, res: l.roof_layout?.result } }
  r.avant = await doc()
  await page.setViewportSize({ width: 1440, height: 900 })
  r.err = await ouvrir(page, id)
  await page.waitForTimeout(2500)
  r.pas.ouverture = await lire(page); await cap(page, 'ACAL1330_1_ouverture')
  for (const nom of ['Panneaux', 'Résultats']) { const e = page.getByTestId('cal-rail-etapes').getByText(nom, { exact: true }); if (await e.count()) { await e.click(); await page.waitForTimeout(1500); r.pas[nom] = await lire(page); await cap(page, 'ACAL1330_2_' + nom) } }
  r.apresChargement = await doc()
  r.rails = await page.getByTestId('cal-rail-etapes').innerText()
  await page.reload(); await page.waitForFunction(() => window.__taqinorRoofBooted === true, null, { timeout: 120000 }); await page.waitForTimeout(3500)
  r.pas.rouvert = await lire(page); await cap(page, 'ACAL1330_3_rouvert')
  r.apresRouvert = await doc()
  ecrire('ACAL1330', r)
})
