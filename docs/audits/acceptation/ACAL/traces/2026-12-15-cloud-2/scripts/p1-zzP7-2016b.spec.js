import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire } from './_e2lib'
test('2016b', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = {}
  let sans = null
  try { sans = await creerCal(request, 'P7-2016s', null, { facture_hiver: null, type_installation: 'residentiel' }) } catch (e) { r.creation = e.message.slice(0, 200) }
  r.sans = sans
  for (const id of [53, sans && sans.id].filter(Boolean)) {
    r['e' + id] = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(1500)
    await page.getByTestId('cal-rail-etapes').getByText('Documents', { exact: true }).click(); await page.waitForTimeout(4000)
    await page.getByText('Prêt à envoyer').first().scrollIntoViewIfNeeded()
    // ouvrir tous les « Autres contrôles »
    const ouverts = await page.evaluate(() => { let n = 0; document.querySelectorAll('details:not([open])').forEach(d => { if (/Autres contrôles|Électrique/.test(d.innerText.slice(0, 40))) { d.open = true; n++ } }); return n })
    for (const b of await page.getByText(/^Autres contrôles/).all()) await b.click().catch(() => {})
    await page.waitForTimeout(800)
    r[id] = await page.evaluate(() => { const t = document.body.innerText; const i = t.indexOf('Prêt à envoyer'); const s = t.slice(i, i + 4500); return { entete: (t.match(/(\d+|Aucun) panneaux?[^\n]*|Lead ·[^\n]*/) || [''])[0], lignes: s.split('\n').filter(l => /Rapport de puissance|puissance des panneaux|Non calculé|conception non|1,50|1,35|capacité|conforme/i.test(l)).slice(0, 8) } })
    r[id].ouverts = ouverts
    await page.getByText(/Puissance des panneaux face/).first().scrollIntoViewIfNeeded().catch(() => {})
    await cap(page, 'ACAL2016b_cal' + id)
  }
  ecrire('2016b', r)
})
