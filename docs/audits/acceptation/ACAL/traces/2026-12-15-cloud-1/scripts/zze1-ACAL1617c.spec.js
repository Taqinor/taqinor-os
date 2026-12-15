import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
test('ACAL1617 economie', async ({ page, context }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  R.err = await ouvrir(page, 50, '?onglet=economie&mode=expert'); await page.waitForTimeout(3000)
  const p = page.getByTestId('cal-panneau-etape')
  R.texte = (await p.innerText()).slice(0, 2500)
  R.mesure = await page.evaluate(() => { const p = document.querySelector('[data-testid=cal-panneau-etape]'); return { sw: p.scrollWidth, cw: p.clientWidth, deb: [...p.querySelectorAll('*')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible' && !/sr-only/.test(String(e.className))).slice(0, 8).map((e) => String(e.className).slice(0, 40) + ':' + e.scrollWidth + '>' + e.clientWidth) } })
  R.vanTriLcoe = await page.evaluate(() => [...document.querySelectorAll('[data-testid=cal-panneau-etape] *')].filter((e) => e.children.length === 0 && /\b(VAN|TRI|LCOE)\b/.test(e.textContent || '')).map((e) => { const r = e.getBoundingClientRect(); return e.textContent.trim().slice(0, 60) + '@' + Math.round(r.x) + ',' + Math.round(r.y) + ' w' + Math.round(r.width) }))
  await cap(page, 'ACAL1617-economie-devis')
  await page.mouse.move(700, 500); await page.mouse.wheel(0, 600); await page.waitForTimeout(600); await cap(page, 'ACAL1617-economie-devis-bas')
  ecrire('ACAL1617c', R)
})
