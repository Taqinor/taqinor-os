import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, rect, cap, ecrire } from './_e2lib'
test('2086', async ({ page, request }) => {
  test.setTimeout(600_000)
  const r = { echant: [] }
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const f = rect({ W: 12, H: 8, n: 12, roofType: 'pitched', pitchDeg: 20 })
  const a = await creerCal(request, 'P2086', (ex) => { const d = f(ex); delete d.poseSurfaces; return d })
  r.cal = a
  const res = []
  page.on('response', async (x) => { if (/calepinages\/\d+\/resultat\//.test(x.url()) && x.request().method() === 'GET') { try { const j = await x.json(); res.push({ t: Date.now(), en_cours: j?.simulation_automatique?.en_cours ?? null, p50: j?.production_annuelle_kwh ?? j?.p50 ?? null, cles: Object.keys(j || {}).slice(0, 12) }) } catch {} } })
  r.err = await ouvrir(page, a.id, '?mode=expert'); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500)
  const t0 = Date.now()
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(2500)
  r.boutonLancer = await page.getByTestId('calx48-lancer-bouton').count()
  if (r.boutonLancer) await page.getByTestId('calx48-lancer-bouton').click()
  await cap(page, 'ACAL2086_1_apres_enregistrer')
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(5000)
    const s = await page.evaluate(() => ({ puce: document.querySelector('[data-testid=cal-puce-simulation-en-cours]')?.innerText ?? null, texte: (document.body.innerText.match(/Simulation[^\n]*/g) || []).slice(0, 3) }))
    r.echant.push({ s: Math.round((Date.now() - t0) / 1000), ...s })
    if (i === 3) await cap(page, 'ACAL2086_2_t20s')
    if (!s.puce && i > 2 && !s.texte.some(t => /en cours/i.test(t))) { break }
  }
  r.res = res.map(x => ({ ...x, t: Math.round((x.t - t0) / 1000) }))
  await cap(page, 'ACAL2086_3_fin')
  ecrire('ACAL2086', r)
})
