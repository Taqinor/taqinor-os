import { test } from '@playwright/test'
import { carteRefusee, amorcer, cap, ecrire } from './_e1lib'
test('ACAL1908', async ({ page, context }) => {
  test.setTimeout(300_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/calepinage/reglages/demarrage-rapide'); await page.waitForSelector('[data-testid=cal-demarrage-rapide]', { timeout: 60000 }); await page.waitForTimeout(4000)
  const R = {}
  R.theme = await page.evaluate(() => document.documentElement.className + '|' + (document.documentElement.dataset.theme || ''))
  R.avant = await page.evaluate(() => ({ layoutContent: !!document.querySelector('.layout-content'), tableLignes: document.querySelectorAll('[data-testid=cal-demarrage-rapide] tbody tr').length }))
  await cap(page, 'ACAL1908-1-avant')
  R.mesure = await page.evaluate(() => {
    const m = document.querySelector('[data-testid=cal-demarrage-rapide] main')
    const se = document.scrollingElement
    const out = { mainExiste: !!m, mainSH: m?.scrollHeight, mainCH: m?.clientHeight }
    if (m) { m.scrollTop = 99999; out.mainScrollTop = m.scrollTop }
    out.seSH = se.scrollHeight; out.seCH = se.clientHeight
    se.scrollTop = 99999; out.seScrollTop = se.scrollTop
    out.bodyScrollTop = document.body.scrollTop
    out.defilants = [...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.clientHeight > 100).map((e) => e.tagName + '.' + String(e.className).slice(0, 40) + ' ' + e.scrollHeight + '/' + e.clientHeight + ' st=' + e.scrollTop)
    const racine = document.querySelector('[data-testid=cal-demarrage-rapide]'); const rr = racine.getBoundingClientRect(); out.racine = { pos: getComputedStyle(racine).position, y: rr.y, h: rr.height, vh: innerHeight }
    return out
  })
  await page.waitForTimeout(500); await cap(page, 'ACAL1908-2-apres-scroll')
  // thème sombre non demandé (clair seul)
  ecrire('ACAL1908', R)
})
