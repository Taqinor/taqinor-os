import { test } from '@playwright/test'
import { amorcer, carteRefusee, creerCal, ouvrir, cap, ecrire, rect } from './_e1lib'
test('891', async ({ page, context, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page)
  const out = {}
  await page.setViewportSize({ width: 1440, height: 900 })
  const c = await creerCal(request, 'E1c891', rect({ W: 12, H: 8, n: 0, neededPanels: 0 })); out.c = c
  const err = await ouvrir(page, c.id, '?mode=expert'); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(1500)
  await page.locator('#rp9-layout-toggle').scrollIntoViewIfNeeded().catch(() => {}); await page.locator('#rp9-layout-toggle').click({ timeout: 20000 }).catch((e) => { out.togErr = e.message.slice(0, 120) }); await page.waitForTimeout(1200)
  out.fillCount0 = await page.locator('#rp9-layout-fill').count()
  if (!out.fillCount0) {
    const pers = page.getByText(/Personnaliser la disposition/).first()
    out.pers = await pers.count(); if (out.pers) { await pers.click(); await page.waitForTimeout(1000) }
  }
  out.fillCount = await page.locator('#rp9-layout-fill').count()
  await cap(page, 'ACAL891-1-avant')
  const st = () => page.locator('#rp9-status').innerText().catch(() => null)
  out.statusAvant = await st()
  await page.locator('#rp9-layout-fill').scrollIntoViewIfNeeded().catch(() => {})
  await page.locator('#rp9-layout-fill').evaluate((el) => { const r = el.getBoundingClientRect(); return { r: [r.x, r.y, r.width, r.height], vis: getComputedStyle(el).visibility } }).then((v) => { out.fillBox = v }); await cap(page, 'ACAL891-1b-panneau'); await page.locator('#rp9-layout-fill').click({ timeout: 20000 }).catch((e) => { out.clicErr = e.message.slice(0, 200) })
  await page.waitForTimeout(3000)
  out.refus = await page.locator('#rp9-layout-fill-refus').count() ? await page.locator('#rp9-layout-fill-refus').innerText() : null
  out.statusApres = await st()
  out.notes = await page.evaluate(() => [...document.querySelectorAll('[id*=layout]')].map((e) => e.id + ': ' + (e.innerText || '').slice(0, 160)).filter((s) => /rempli|panneaux/i.test(s)))
  out.bandeau = await page.evaluate(() => document.body.innerText.match(/[^\n]*(Toit rempli|panneaux posés|panneaux)[^\n]*/g)?.slice(0, 6))
  await cap(page, 'ACAL891-2-apres-remplir')
  out.err = err
  ecrire('ACAL891-mesures', out)
})
