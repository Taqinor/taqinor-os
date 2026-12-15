import { test } from '@playwright/test'
import { amorcer, carteRefusee, creerCal, cap, ecrire } from './_e1lib'
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
test('423r 16 touches, Plein écran en dernier', async ({ page, context, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page)
  const c = await creerCal(request, 'E1r423', null)
  const err = []; page.on('pageerror', (e) => err.push(e.message))
  await page.goto(`/devis-design/${c.lead}`)
  await page.locator('.rp9-host').first().waitFor({ timeout: 60000 }); await page.waitForTimeout(5000)
  const sel = '.rp9-host button:visible, .rp9-host .rp9-chip:visible'
  const n = await page.locator(sel).count()
  const infos = []
  for (let i = 0; i < n; i++) infos.push(await page.locator(sel).nth(i).evaluate((e, i) => ({ i, t: (e.id || e.getAttribute('aria-label') || e.textContent.trim().slice(0, 28)), dis: e.disabled }), i))
  const ordre = [...infos.filter(x => !/Plein écran/i.test(x.t)), ...infos.filter(x => /Plein écran/i.test(x.t))]
  const res = []; const url0 = page.url()
  for (const x of ordre) {
    const el = page.locator(sel).nth(x.i)
    const r = { t: x.t, dis: x.dis }
    if (/Fermer/.test(x.t)) { r.saute = true; res.push(r); continue }
    try { await el.scrollIntoViewIfNeeded({ timeout: 4000 }); const b = await el.boundingBox(); r.h = b && Math.round(b.height); await el.tap({ timeout: 8000, noWaitAfter: true, force: x.dis ? false : false }); await page.waitForTimeout(500); r.ok = true } catch (e) { r.ok = false; r.err = e.message.split('\n')[0].slice(0, 100) }
    if (page.url() !== url0) { r.nav = page.url(); await page.goto(url0); await page.locator('.rp9-host').first().waitFor({ timeout: 60000 }); await page.waitForTimeout(3000) }
    r.ecart = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    res.push(r)
  }
  r_last: { await cap(page, 'ACAL423-reprise-apres-plein-ecran') }
  ecrire('ACAL423r', { n, ordre: ordre.map(x => x.t), res, err })
})
