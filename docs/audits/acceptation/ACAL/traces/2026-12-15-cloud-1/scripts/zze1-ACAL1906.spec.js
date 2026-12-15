import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
test.use({ viewport: { width: 390, height: 844 }, hasTouch: false })
test('ACAL1906', async ({ page, context }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page)
  const R = { moteur: 'chromium' }
  const mes = (sel) => page.evaluate((s) => {
    const e = document.querySelector(s); if (!e) return null
    const r = e.getBoundingClientRect(); const x = Math.round(r.x + r.width / 2)
    const haut = document.elementFromPoint(x, r.top + 2), bas = document.elementFromPoint(x, r.bottom - 2), milieu = document.elementFromPoint(x, r.top + r.height / 2)
    const nom = (n) => n ? n.tagName + '.' + String(n.className).slice(0, 40) + (n === e ? ' (=curseur)' : e.contains(n) ? ' (dans)' : ' (autre)') : null
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), pointer: matchMedia('(pointer: coarse)').matches, hover: matchMedia('(hover: none)').matches, haut: nom(haut), milieu: nom(milieu), bas: nom(bas), cs: { height: getComputedStyle(e).height, margin: getComputedStyle(e).margin, padding: getComputedStyle(e).padding, clip: getComputedStyle(e).backgroundClip } }
  }, sel)
  R.err = await ouvrir(page, 50, '?mode=guide'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click().catch(async () => { await page.getByTestId('cal-etape-panneaux').click() }); await page.waitForTimeout(3000)
  R.atelier = await mes('.cal-pan-heure[aria-label="Heure du soleil"]')
  await page.locator('.cal-pan-heure').first().scrollIntoViewIfNeeded().catch(() => {})
  await cap(page, 'ACAL1906-1-atelier-panneaux')
  await page.goto('/calepinage/50/client'); await page.waitForTimeout(9000)
  R.client = await mes('.cal-pan-heure')
  R.clientSel = await page.evaluate(() => [...document.querySelectorAll('[class*="soleil"],[class*="pan-heure"]')].map((e) => String(e.className).slice(0, 60) + ' ' + e.tagName + ' ' + Math.round(e.getBoundingClientRect().height)))
  await cap(page, 'ACAL1906-2-client')
  ecrire('ACAL1906', R)
})
