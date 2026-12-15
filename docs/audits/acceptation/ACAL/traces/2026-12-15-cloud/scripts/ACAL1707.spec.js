import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_t1lib'
const snip = (t, re, n = 160) => { const m = t.match(re); return m ? t.slice(Math.max(0, m.index - 40), m.index + n).replace(/\s+/g, ' ') : null }
test('ACAL1707', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  const mk = (d) => { const o = rect({ W: 12, H: 8, n: 4, neededPanels: 4 })(d); delete o.scene; delete o.poseSurfaces; delete o.optimisation; o.result = { panels: 4, kwc: 2.88, annualKwh: 5000 }; return o }
  const { id } = await creerCal(request, 'T1-1707', mk, { facture_hiver: '900', facture_ete: '900' })
  const r = { id }; const txt = () => page.evaluate(() => document.body.innerText)
  r.err = await ouvrir(page, id)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).first().click(); await page.waitForTimeout(2500)
  await cap(page, 'ACAL1707_0_depart')
  r.avant = { header: snip(await txt(), /panneaux? ·|Aucun panneau/, 80) }
  await page.getByRole('button', { name: '2 pans', exact: true }).click(); await page.waitForTimeout(4000)
  await cap(page, 'ACAL1707_1_2pans')
  r.apres2pans = { header: snip(await txt(), /panneaux? ·|Aucun panneau/, 80), devisActif: await page.getByRole('button', { name: /Générer le devis/ }).isEnabled() }
  await page.getByRole('button', { name: /Enregistrer le calepinage/ }).click(); await page.waitForTimeout(4000)
  ecrire('ACAL1707', r); await page.reload(); await page.waitForFunction(() => window.__taqinorRoofBooted, null, { timeout: 120000 }); await page.waitForTimeout(3000)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).first().click({ timeout: 8000 }).catch(() => {}); await page.waitForTimeout(3000)
  const t = await txt()
  r.rouvert = { header: snip(t, /panneaux? ·|Aucun panneau/, 80), pose: snip(t, /Pose actuelle/, 140), pct: [...new Set(t.match(/[≈~]?\s?\d+ ?%/g) || [])].slice(0, 10), recommande: snip(t, /Recommand/, 160) }
  await cap(page, 'ACAL1707_2_panneaux_rouvert')
  ecrire('ACAL1707', r)
})
