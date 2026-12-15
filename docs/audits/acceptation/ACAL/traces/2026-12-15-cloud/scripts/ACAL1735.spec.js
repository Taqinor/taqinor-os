import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_t1lib'
const snip = (t, re, n = 160) => { const m = t.match(re); return m ? t.slice(Math.max(0, m.index - 40), m.index + n).replace(/\s+/g, ' ') : null }
test('ACAL1735', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  const { id } = await creerCal(request, 'T1-1735', rect({ W: 12, H: 8, n: 4, neededPanels: 4, extra: { scene: undefined, poseSurfaces: undefined, optimisation: undefined } }))
  const r = { id }; const txt = () => page.evaluate(() => document.body.innerText)
  r.err = await ouvrir(page, id)
  await page.getByText('Toit', { exact: true }).first().click().catch(() => {})
  await cap(page, 'ACAL1735_0_toit')
  r.avant = { header: snip(await txt(), /panneaux? ·|Aucun panneau/, 80), confirmer: await page.getByRole('button', { name: /Confirmer/ }).count() }
  await page.getByRole('button', { name: '2 pans', exact: true }).click(); await page.waitForTimeout(4000)
  await cap(page, 'ACAL1735_1_2pans')
  const t1 = await txt()
  r.apres2pans = { header: snip(t1, /panneaux? ·|Aucun panneau/, 80), pente: snip(t1, /pente|Pente/, 200), confirmer: await page.getByRole('button', { name: /Confirmer/ }).count() }
  const btn = page.getByRole('button', { name: /Confirmer/ })
  if (await btn.count()) { r.nbConfirmerVisibles = await btn.count(); await btn.first().click(); await page.waitForTimeout(2500) }
  await cap(page, 'ACAL1735_2_confirme')
  const t2 = await txt(); r.apresConfirmer = { pente: snip(t2, /pente|Pente/, 200), confirmer: await page.getByRole('button', { name: /Confirmer/ }).count() }
  // Prêt à envoyer ?
  for (const nom of ['Électrique', 'Résultats', 'Documents', 'Panneaux']) {
    await page.getByTestId('cal-rail-etapes').getByText(nom, { exact: true }).click().catch(() => {}); await page.waitForTimeout(2000)
    const t = await txt(); const s = snip(t, /Prêt à envoyer/, 500); const j = snip(t, /jamais été confirmée/, 120)
    r['etape_' + nom] = { pret: s, jamais: j }; if (s || j) await cap(page, 'ACAL1735_3_' + nom)
  }
  await page.getByRole('button', { name: /Générer le devis/ }).click().catch(() => {}); await page.waitForTimeout(3000)
  const t3 = await txt(); r.devis = { pret: snip(t3, /Prêt à envoyer/, 500), jamais: snip(t3, /jamais été confirmée/, 120) }
  await cap(page, 'ACAL1735_4_devis')
  await page.getByRole('button', { name: /Enregistrer le calepinage/ }).click().catch(() => {}); await page.waitForTimeout(4000)
  await page.reload(); await page.waitForFunction(() => window.__taqinorRoofBooted, null, { timeout: 120000 }); await page.waitForTimeout(3000)
  await page.getByTestId('cal-rail-etapes').getByText('Documents', { exact: true }).click(); await page.waitForTimeout(2500)
  await page.getByText(/Toit — /).first().click().catch(() => {}); await page.waitForTimeout(1000)
  const t4 = await txt(); r.apresSauvegarde = { header: snip(t4, /panneaux? ·|Aucun panneau/, 60), pret: snip(t4, /Prêt à envoyer/, 120), jamais: snip(t4, /jamais été confirmée/, 160), toit: snip(t4, /Toit — /, 400) }
  await cap(page, 'ACAL1735_5_docs_apres_sauvegarde')
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2000)
  r.toitRecharge = { confirmer: await page.getByRole('button', { name: /Confirmer/ }).count(), pente: snip(await txt(), /Pente et orientation/, 200) }
  await cap(page, 'ACAL1735_6_toit_recharge')
  ecrire('ACAL1735', r)
})
