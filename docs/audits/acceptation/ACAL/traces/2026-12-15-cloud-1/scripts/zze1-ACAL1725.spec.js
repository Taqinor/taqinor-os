import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
test('ACAL1725', async ({ page, context }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  R.err = await ouvrir(page, 50, '?mode=guide'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Documents', { exact: true }).click(); await page.waitForTimeout(3500)
  await cap(page, 'ACAL1725-documents')
  R.mesures = await page.evaluate(() => {
    const g = document.querySelector('[data-testid=cal-pret-groupes]'); if (!g) return null
    const chain = []; let e = g
    while (e && e !== document.body) { chain.push({ tag: e.tagName, cls: String(e.className).slice(0, 50), tid: e.dataset.testid || '', sh: e.scrollHeight, ch: e.clientHeight, diff: e.scrollHeight - e.clientHeight, oy: getComputedStyle(e).overflowY, h: e.style.height, mh: e.style.maxHeight }); if (e.classList.contains('cdoc-colonne')) break; e = e.parentElement }
    const r = g.getBoundingClientRect()
    const groupes = [...g.querySelectorAll('details, [data-testid*=groupe]')].map((d) => { const b = d.getBoundingClientRect(); return (d.dataset.testid || d.tagName) + '|' + (d.open ?? '') + '|' + d.innerText.split('\n')[0].slice(0, 60) + '|y' + Math.round(b.y) + ' h' + Math.round(b.height) })
    return { rect: { y: Math.round(r.y), h: Math.round(r.height), bottom: Math.round(r.bottom) }, chain, groupes, vh: innerHeight, texte: g.innerText.slice(0, 2500) }
  })
  R.entete = await page.evaluate(() => (document.querySelector('[data-testid=cal-pret-a-envoyer]')?.innerText || '').slice(0, 400))
  ecrire('ACAL1725', R)
})
