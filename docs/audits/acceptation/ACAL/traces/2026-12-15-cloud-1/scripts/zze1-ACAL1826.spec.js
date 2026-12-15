import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { amorcer, cap, OUT } from './_e1lib'
import { MES } from './zze1-lib2'
const LISTE = (cote) => () => {
  const g = window.__el, b = window.__box, a = window.__anc
  const r = {}
  const apr = document.querySelector('[data-testid=acal405-appliquer]') || window.__el(/Remplir les 6 r/)
  const entete = g(/^Valeur proposée$/); r.carte = b(a(entete, 1000, 300))
  const tsm = g(/^Tout saisir à la main$/); r.pied = b(a(tsm, 1000, 50))
  r.bouton = b(apr || g(/Remplir les|Aucun réglage/))
  const val = g(/^0,05$|^2$/); r.valeur = b(val)
  r.pastilleDoree = (() => { const p = val && val.parentElement; const d = p && [...p.querySelectorAll('*')].find((x) => { const q = x.getBoundingClientRect(); return q.width > 3 && q.width < 12 && Math.abs(q.width - q.height) < 2 }); return d ? { l: Math.round(d.getBoundingClientRect().width), fond: getComputedStyle(d).backgroundColor } : null })()
  const leg = g(/valeur publiée, non mesurée/); r.legende = b(leg && (leg.parentElement.getBoundingClientRect().width < 400 ? leg.parentElement : leg))
  const fil = g(/^Démarrage rapide$/); r.filArianeFeuille = b(fil)
  const fa = g(/^Calepinage$/); r.bandeau = b(a(fa, 1000, 40))
  r.fond = window.__fond(document.querySelector('[data-testid=cal-demarrage-rapide]') || document.body)
  r.fondPage = getComputedStyle(document.body).backgroundColor
  r.commandes = [...document.querySelectorAll('button, a[href], input, select, textarea')].filter((e) => { const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0 && q.bottom > 0 && q.top < innerHeight }).length
  r.barreLateraleErp = [...document.querySelectorAll('aside, nav')].map((e) => { const q = e.getBoundingClientRect(); return { tag: e.tagName, x: Math.round(q.x), l: Math.round(q.width), h: Math.round(q.height) } }).filter((x) => x.l > 150 && x.l < 320 && x.h > 400)
  return r
}
test('1826', async ({ page, context }) => {
  test.setTimeout(200000)
  await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/calepinage/reglages/demarrage-rapide'); await page.waitForTimeout(4000)
  await page.evaluate(MES); const reel = await page.evaluate(LISTE('reel'))
  await cap(page, 'ACAL1826-1-reel-1440x900')
  // état « à remplir » : retirer le profil (geste UI), mesurer, ré-appliquer
  const ret = page.getByTestId('acal405-retirer'); const r2 = {}
  if (await ret.count()) { await ret.click(); await page.waitForTimeout(3500) }
  r2.boutonLibelle = await page.getByTestId('acal405-appliquer').innerText().catch(() => null)
  await page.evaluate(MES); r2.mesures = await page.evaluate(LISTE('reel2'))
  await cap(page, 'ACAL1826-3-reel-etat-a-remplir')
  const ap = page.getByTestId('acal405-appliquer'); if (await ap.isEnabled()) { await ap.click(); await page.waitForTimeout(3500) }
  r2.apresReapplication = await page.getByTestId('acal405-appliquer').innerText().catch(() => null)
  const p2 = await context.newPage(); await p2.setViewportSize({ width: 1440, height: 900 })
  await p2.route(/^https?:/, (r) => r.abort())
  await p2.goto('file:///home/user/pile/docs/audits/l5-calepinage/maquettes-v2/DemarrageRapide.dc.html'); await p2.waitForTimeout(1500)
  await p2.evaluate(MES); const maq = await p2.evaluate(LISTE('maq'))
  await p2.screenshot({ path: OUT + '/captures/ACAL1826-2-maquette-v2-1440x900.png' })
  writeFileSync(OUT + '/ACAL1826-mesures.json', JSON.stringify({ reel, reelAremplir: r2, maquette: maq }, null, 2))
})
