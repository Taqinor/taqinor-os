import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
test('ACAL1725b', async ({ page, context }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  await ouvrir(page, 50, '?mode=guide'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Documents', { exact: true }).click(); await page.waitForTimeout(15000)
  await cap(page, 'ACAL1725-documents-15s')
  R.ancetres = await page.evaluate(() => { const out = []; let e = document.querySelector('[data-testid=cal-pret-groupes]'); while (e) { const cs = getComputedStyle(e); out.push(e.tagName + '.' + String(e.className).slice(0, 40) + ' sh' + e.scrollHeight + ' ch' + e.clientHeight + ' oy=' + cs.overflowY + ' st=' + e.scrollTop); e = e.parentElement } return out })
  R.scrollable = await page.evaluate(() => { const g = document.querySelector('[data-testid=cal-pret-groupes]'); let e = g; const res = []; while (e) { if (e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)) res.push(e.tagName + '.' + String(e.className).slice(0, 40) + ' diff' + (e.scrollHeight - e.clientHeight)); e = e.parentElement } return res })
  // faire défiler l'ancêtre défilant le plus proche pour voir le bas
  R.dernier = await page.evaluate(() => { const g = document.querySelector('[data-testid=cal-pret-groupes]'); const d = [...g.children].pop(); const r = d.getBoundingClientRect(); return { y: Math.round(r.y), b: Math.round(r.bottom), vh: innerHeight } })
  R.apercu = await page.evaluate(() => (document.querySelector('[data-testid=cal-etape-documents], .cdoc')?.innerText || '').slice(0, 300))
  ecrire('ACAL1725b', R)
})
