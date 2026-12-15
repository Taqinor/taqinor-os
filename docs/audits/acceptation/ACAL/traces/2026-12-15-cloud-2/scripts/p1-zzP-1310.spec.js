import { test } from '@playwright/test'
import { amorcer, ecrire, carteRefusee } from './_e2lib'
const S = async (page, nom, o = {}) => page.screenshot({ path: `/home/user/sortie/p1/captures/${nom}.png`, ...o })
test('1310', async ({ page, context }) => {
  test.setTimeout(200_000)
  const R = {}; const err = []
  page.on('console', (m) => { if (m.type() === 'error') err.push(m.text().slice(0, 150)) })
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/calepinage'); await page.waitForTimeout(5000)
  await S(page, 'ACAL1310_1_liste'); await S(page, 'ACAL1310_1b_liste_pleine', { fullPage: true })
  R.texte = await page.evaluate(() => document.body.innerText)
  R.titre = await page.evaluate(() => { const h = document.querySelector('h1'); return h && { t: h.innerText, fs: getComputedStyle(h).fontSize } })
  R.grille = await page.evaluate(() => { const cards = [...document.querySelectorAll('a[href^="/calepinage/"], [data-testid*=carte]')]; const lefts = [...new Set(cards.map((c) => Math.round(c.getBoundingClientRect().left)))]; return { n: cards.length, lefts } })
  const f = page.getByRole('button', { name: /Filtres/ }); R.nFiltres = await f.count()
  if (R.nFiltres) { await f.first().click(); await page.waitForTimeout(1000); await S(page, 'ACAL1310_2_filtres'); R.filtres = await page.evaluate(() => [...document.querySelectorAll('select, input')].filter((e) => e.getBoundingClientRect().width > 0).map((e) => (e.getAttribute('aria-label') || e.name || e.placeholder || e.id) + ':' + e.tagName)) }
  const mes = page.getByRole('button', { name: /Mes calepinages/ }); R.nMes = await mes.count()
  if (R.nMes) { await mes.first().click(); await page.waitForTimeout(2500); await S(page, 'ACAL1310_3_mes'); R.mes = (await page.evaluate(() => document.body.innerText)).slice(0, 500) }
  const p2 = await context.newPage(); await p2.setViewportSize({ width: 1440, height: 900 }); await p2.goto('file:///home/user/pile/docs/audits/l5-calepinage/maquettes-v2/Liste.dc.html'); await p2.waitForTimeout(2500); await S(p2, 'ACAL1310_4_maquette_Liste')
  R.err = err; ecrire('ACAL1310', R)
})
