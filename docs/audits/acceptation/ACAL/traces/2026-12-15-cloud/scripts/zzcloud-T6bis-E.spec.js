import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_t1lib'
test('T6bis E : 1634 avec degradation', async ({ page }) => {
  test.setTimeout(300_000)
  const id = readFileSync(OUT + '/T6-cal-id.txt', 'utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id, etat: "état préparé par le shell : FicheTechnique pk=86 (Jinko 710W) degradation_annuelle_pct=0.45, degradation_annee1_pct=1.0 (valeurs d'origine : NULL)" }
  const txt = () => page.evaluate(() => document.body.innerText.replace(/\n+/g, ' | '))
  const ex = (t, re, n = 260) => [...t.matchAll(new RegExp('.{0,' + n + '}(?:' + re + ').{0,' + n + '}', 'gi'))].map(m => m[0]).slice(0, 4)
  r.err = await ouvrir(page, id, '?onglet=production&mode=expert'); await page.waitForTimeout(3500)
  r.avantRelance = ex(await txt(), 'Dans 25 ans|Dans la durée|ne porte pas sa dégradation')
  const b = page.getByRole('button', { name: /^(Recalculer|Relancer la sim)/ }).first()
  r.bouton = await b.innerText().catch(() => null)
  await b.click(); await page.waitForTimeout(4000)
  for (let i = 0; i < 40; i++) { if (!(await page.getByText(/Simulation en cours/).count())) break; await page.waitForTimeout(3000) }
  await page.waitForTimeout(3000)
  const t = await txt()
  r.apresRelance = ex(t, 'Dans 25 ans|Dans la durée|ne porte pas sa dégradation|Année basse')
  await cap(page, 'T6bis_E_1_production')
  await page.getByText(/Dans 25 ans/).first().scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(600); await cap(page, 'T6bis_E_2_ligne_duree')
  r.toit = null
  await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(3500)
  r.toit = ex(await txt(), 'Dans 25 ans|Dans la durée')
  await cap(page, 'T6bis_E_3_toit')
  ecrire('T6bis_E', r)
})
