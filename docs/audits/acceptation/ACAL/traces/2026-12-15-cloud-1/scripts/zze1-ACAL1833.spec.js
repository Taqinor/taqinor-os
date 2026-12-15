import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, OUT } from './_e1lib'
import { MES } from './zze1-lib2'
const LIRE = () => {
  const g = window.__el, b = window.__box, a = window.__anc, r = {}
  r.texte = document.body.innerText.slice(0, 3500)
  r.cartes = {}
  for (const [k, re] of [['sur', /Ce qui est déjà sûr/], ['plafond', /^Plafond$/], ['demarrage', /^Démarrage rapide$/], ['anneesBasses', /Années basses/], ['ip', /Indice de performance/]]) { const e = g(re); r.cartes[k] = e ? b(a(e, 200, 60)) : null }
  const tuiles = ['Panneaux', 'Puissance', 'Raccordement', 'Ombres proches']; r.tuiles = {}
  for (const t of tuiles) { const e = g(new RegExp('^' + t + '$', 'i')); r.tuiles[t] = e ? { lib: b(e), carte: b(a(e, 100, 50)) } : null }
  const nb = [...document.querySelectorAll('body *')].filter((e) => /^\d[\d\s  ]*\s?kWh$|^\d[\d\s  ]{3,}$/.test(window.__own(e)) && e.getBoundingClientRect().width > 0)
  r.grosChiffres = nb.map((e) => ({ t: window.__own(e), c: window.__own(e).replace(/ /g, '‹NBSP›').replace(/ /g, '‹NNBSP›'), px: getComputedStyle(e).fontSize, l: Math.round(e.getBoundingClientRect().width) })).slice(0, 8)
  r.renseigner = [...document.querySelectorAll('button, a')].filter((e) => /^Renseigner/.test(e.innerText.trim()) && e.getBoundingClientRect().width > 0).map((e) => ({ t: e.innerText.trim(), ...b(e) })).slice(0, 4)
  const vr = g(/Voir les valeurs/); r.voirLesValeurs = vr ? b(vr.closest('a, button') || vr) : null
  r.reglagesVides = (document.body.innerText.match(/\d+ réglages? vides?/) || [null])[0]
  return r
}
test('1833', async ({ page, context }) => {
  test.setTimeout(300000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/calepinage/reglages/demarrage-rapide'); await page.waitForTimeout(4000)
  const ret = page.getByTestId('acal405-retirer'); if (await ret.count()) { await ret.click(); await page.waitForTimeout(3500) }
  const err = await ouvrir(page, 31); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(4000)
  const rel = page.getByRole('button', { name: /^Relancer/ }); if (await rel.count()) await rel.first().click()
  for (let i = 0; i < 20; i++) { await page.waitForTimeout(8000); const t = await page.evaluate(() => document.body.innerText); if (!/Simulation en cours|Calcul en cours|Calcul à refaire/.test(t)) break }
  await page.waitForTimeout(3000)
  await page.evaluate(MES); const reel = await page.evaluate(LIRE)
  await cap(page, 'ACAL1833-1-reel-resultats-1440x900')
  await page.goto('/calepinage/31?onglet=production'); await page.waitForTimeout(8000)
  await cap(page, 'ACAL1833-3-reel-onglet-production')
  const p2 = await context.newPage(); await p2.setViewportSize({ width: 1440, height: 900 }); await p2.route(/^https?:/, (r) => r.abort())
  await p2.goto('file:///home/user/pile/docs/audits/l5-calepinage/maquettes-v2/ResultatsIncomplet.dc.html'); await p2.waitForTimeout(1500)
  await p2.evaluate(MES); const maq = await p2.evaluate(LIRE)
  await p2.screenshot({ path: OUT + '/captures/ACAL1833-2-maquette-v2.png' })
  // remise en état : ré-appliquer le profil, relancer la simulation
  await page.goto('/calepinage/reglages/demarrage-rapide'); await page.waitForTimeout(4000)
  const ap = page.getByTestId('acal405-appliquer'); if (await ap.isEnabled()) { await ap.click(); await page.waitForTimeout(3500) }
  await ouvrir(page, 31); await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(4000)
  const rel2 = page.getByRole('button', { name: /^Relancer/ }); if (await rel2.count()) await rel2.first().click()
  for (let i = 0; i < 20; i++) { await page.waitForTimeout(8000); const t = await page.evaluate(() => document.body.innerText); if (!/Simulation en cours|Calcul en cours|Calcul à refaire/.test(t)) break }
  reel.remiseEnEtat = (await page.evaluate(() => document.body.innerText)).includes('Simulation à jour')
  writeFileSync(OUT + '/ACAL1833-mesures.json', JSON.stringify({ reel, maquette: maq, err }, null, 2))
})
