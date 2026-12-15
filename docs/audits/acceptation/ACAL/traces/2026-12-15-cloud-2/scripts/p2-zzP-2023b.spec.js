import { test } from '@playwright/test'
import { carteRefusee, amorcer, cap, ecrire } from './_e2lib'
test('2023b', async ({ page }) => {
  test.setTimeout(300_000)
  const r = {}
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  for (const id of [6, 7, 2]) {
    let ctx = null
    page.on('response', async (x) => { if (/calepinages\/\d+\/design-context\//.test(x.url()) && x.url().includes('/' + id + '/')) { try { ctx = await x.json() } catch {} } })
    await page.goto(`/calepinage/${id}/client`); await page.waitForTimeout(7000)
    await cap(page, `ACAL2023_c${id}_client`)
    r[id] = { chiffrage: ctx && ctx.chiffrage, tuiles: await page.evaluate(() => document.querySelector('[data-testid=client-tuiles]')?.innerText ?? null), mentions: await page.evaluate(() => [...document.querySelectorAll('.cal-client-mention')].map(e => e.innerText)) }
  }
  ecrire('ACAL2023b', r)
})
