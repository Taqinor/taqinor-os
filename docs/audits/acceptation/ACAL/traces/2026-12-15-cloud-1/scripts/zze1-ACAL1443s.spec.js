import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, OUT, rect } from './_e1lib'
for (const theme of ['clair', 'sombre']) {
  test('1443s ' + theme, async ({ page, context, request }) => {
    test.setTimeout(300_000)
    await page.setViewportSize({ width: 1440, height: 900 })
    if (theme === 'sombre') { await page.emulateMedia({ colorScheme: 'dark' }); await context.addInitScript(() => { try { localStorage.setItem('taqinor-theme', 'dark') } catch {} }) }
    await carteRefusee(context); await amorcer(page)
    const c = await creerCal(request, 'E1-1443s', rect({ W: 12.4, H: 8.6, n: 6 }))
    await ouvrir(page, c.id, '?mode=expert'); await page.waitForTimeout(3000)
    await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click().catch(() => {}); await page.waitForTimeout(3000)
    const R = { theme, id: c.id }
    const bloc = page.getByTestId('cal-calage-import'); await bloc.scrollIntoViewIfNeeded()
    await bloc.locator('input[type=file]').first().setInputFiles('/tmp/claude-0/s/209372078617/scratchpad/plan-demo.dxf')
    await page.getByTestId('cal-calage-analyser').click(); await page.waitForTimeout(3000)
    await page.getByTestId('cal-calage-calque').selectOption({ index: 1 })
    await page.getByTestId('cal-calage-proposer').click(); await page.waitForTimeout(4000)
    // image de fond
    const img = page.locator('input[type=file][accept*=png], input[type=file][accept*=image]').first()
    R.imgInput = await img.count()
    if (R.imgInput) { await img.setInputFiles('/tmp/claude-0/s/209372078617/scratchpad/plan-demo.png'); await page.getByRole('button', { name: /Poser comme fond/ }).click(); await page.waitForTimeout(3000) }
    const plan = page.getByTestId('cal-calage-plan')
    await page.getByTestId('cal-calage-echelle').scrollIntoViewIfNeeded(); await page.waitForTimeout(500)
    R.echelle = await page.getByTestId('cal-calage-echelle').innerText()
    R.mesures = await page.evaluate(() => [...document.querySelectorAll('[data-testid=cal-calage-plan] label')].map(l => { const i = l.querySelector('input'); const r = i?.getBoundingClientRect(); const lr = l.getBoundingClientRect(); return { lib: l.innerText.replace(/\n/g, ' | '), inpW: r && Math.round(r.width), inpH: r && Math.round(r.height), labW: Math.round(lr.width), coupe: [...l.querySelectorAll('*')].some(e => e.children.length === 0 && e.scrollWidth > e.clientWidth + 1) } }))
    await cap(page, `ACAL1443s-${theme}-2-echelle`)
    await plan.scrollIntoViewIfNeeded(); await page.evaluate(() => document.querySelector('[data-testid=cal-calage-plan]').scrollIntoView({ block: 'end' })); await page.waitForTimeout(500)
    await cap(page, `ACAL1443s-${theme}-3-bas`)
    R.fond = await page.evaluate(() => document.body.innerText.match(/fond[^\n]{0,80}/gi)?.slice(0, 6))
    writeFileSync(`${OUT}/ACAL1443s-${theme}.json`, JSON.stringify(R, null, 2))
  })
}
