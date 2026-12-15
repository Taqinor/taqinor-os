import { test } from '@playwright/test'
import { amorcer, carteRefusee, creerCal, cap, ecrire } from './_e1lib'
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
test('423 toucher chaque puce', async ({ page, context, request }) => {
  test.setTimeout(300_000)
  await carteRefusee(context); await amorcer(page)
  const c = await creerCal(request, 'E1c423b', null)
  const err = []; page.on('pageerror', (e) => err.push(e.message))
  await page.goto(`/devis-design/${c.lead}`)
  await page.locator('.rp9-host').first().waitFor({ timeout: 60000 }); await page.waitForTimeout(5000)
  const n = await page.locator('.rp9-host button:visible, .rp9-host .rp9-chip:visible').count()
  const res = []; const url0 = page.url()
  for (let i = 0; i < n; i++) {
    const el = page.locator('.rp9-host button:visible, .rp9-host .rp9-chip:visible').nth(i)
    const info = await el.evaluate((e) => ({ t: (e.id || e.getAttribute('aria-label') || e.textContent.trim().slice(0, 24)), h: Math.round(e.getBoundingClientRect().height), w: Math.round(e.getBoundingClientRect().width), chip: e.classList.contains('rp9-chip') })).catch(() => null)
    if (!info) continue
    if (/Fermer/.test(info.t)) { info.saute = true; res.push(info); continue }
    try { await el.tap({ timeout: 4000, noWaitAfter: true }); await page.waitForTimeout(400); info.ok = true } catch (e) { info.ok = false; info.err = e.message.split('\n')[0].slice(0, 90) }
    if (page.url() !== url0) { info.nav = page.url(); await page.goto(url0); await page.locator('.rp9-host').first().waitFor({ timeout: 60000 }); await page.waitForTimeout(3000) }
    info.ecart = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    res.push(info)
  }
  await cap(page, 'ACAL423-4-apres-touches')
  ecrire('ACAL423-touches', { n, res, err })
})
