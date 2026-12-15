import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, OUT, rect } from './_e1lib'
for (const theme of ['clair', 'sombre']) {
  test('1443r2 ' + theme, async ({ page, context, request }) => {
    test.setTimeout(300_000)
    await page.setViewportSize({ width: 1440, height: 900 })
    if (theme === 'sombre') { await page.emulateMedia({ colorScheme: 'dark' }); await context.addInitScript(() => { try { localStorage.setItem('taqinor-theme', 'dark') } catch {} }) }
    await carteRefusee(context); await amorcer(page)
    const c = await creerCal(request, 'E1-1443r2', rect({ W: 12.4, H: 8.6, n: 6 }))
    await ouvrir(page, c.id, '?mode=expert'); await page.waitForTimeout(3000)
    await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click().catch(() => {}); await page.waitForTimeout(3000)
    const R = { theme, id: c.id }
    const bloc = page.getByTestId('cal-calage-import'); await bloc.scrollIntoViewIfNeeded()
    await bloc.locator('input[type=file]').first().setInputFiles('/tmp/claude-0/s/209372078617/scratchpad/plan-demo.dxf')
    await page.getByTestId('cal-calage-analyser').click(); await page.waitForTimeout(3000)
    await page.getByTestId('cal-calage-calque').selectOption({ index: 1 }).catch(async () => { await page.getByTestId('cal-calage-calque').selectOption({ label: /TOIT/ }) })
    await page.getByTestId('cal-calage-proposer').click(); await page.waitForTimeout(4000)
    const plan = page.getByTestId('cal-calage-plan')
    R.planPresent = await plan.count()
    if (R.planPresent) {
      await plan.scrollIntoViewIfNeeded(); await page.waitForTimeout(500)
      R.texte = await plan.innerText()
      R.champs = await page.evaluate(() => [...document.querySelectorAll('[data-testid^=cal-calage-champ-]')].filter(e => e.closest('[data-testid=cal-calage-plan]')).map((l) => { const i = l.querySelector('input,select'); const r = i?.getBoundingClientRect(), cs = i && getComputedStyle(i); const lr = l.getBoundingClientRect(); return { t: l.dataset.testid, lib: l.innerText.slice(0, 80), h: r && Math.round(r.height), w: r && Math.round(r.width), lw: Math.round(lr.width), bord: cs && cs.borderTopWidth + ' ' + cs.borderTopColor, fond: cs && cs.backgroundColor, coupe: [...l.querySelectorAll('*')].some(e => e.children.length === 0 && e.scrollWidth > e.clientWidth + 1) } }))
      await cap(page, `ACAL1443r2-${theme}-1-plan-joint`)
    } else { R.corps = (await bloc.innerText()).slice(0, 800); await cap(page, `ACAL1443r2-${theme}-0-sans-plan`) }
    writeFileSync(`${OUT}/ACAL1443r2-${theme}.json`, JSON.stringify(R, null, 2))
  })
}
