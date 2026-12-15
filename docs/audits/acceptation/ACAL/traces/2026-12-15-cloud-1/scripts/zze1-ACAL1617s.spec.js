import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
test('ACAL1617s', async ({ page, context }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  for (const k of ['economie', 'pertes']) {
    R[k+'err'] = await ouvrir(page, 31, `?onglet=${k}&mode=expert`); await page.waitForTimeout(4000)
    const p = page.getByTestId('cal-panneau-etape')
    R[k] = { texte: (await p.innerText().catch(() => '')).slice(0, 1800),
      mes: await page.evaluate(() => { const p = document.querySelector('[data-testid=cal-panneau-etape]'); if(!p) return null; const r=p.getBoundingClientRect(); return { x: Math.round(r.x), w: Math.round(r.width), sw: p.scrollWidth, cw: p.clientWidth, deb: [...p.querySelectorAll('*')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible').slice(0, 6).map((e) => String(e.className).slice(0, 40) + ':' + e.scrollWidth + '>' + e.clientWidth) } }) }
    await cap(page, `ACAL1617s-${k}-1`)
    await page.getByTestId('cal-panneau-etape').evaluate((e) => { const s = [e, ...e.querySelectorAll('*')].find((x) => x.scrollHeight > x.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(x).overflowY)); if (s) s.scrollTop = 700 }); await page.waitForTimeout(700); await cap(page, `ACAL1617s-${k}-2`)
  }
  ecrire('ACAL1617s', R)
})
