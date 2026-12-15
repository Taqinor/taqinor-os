import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
const MES = () => { const bs = [...document.querySelectorAll('button')].filter(b => { const r = b.getBoundingClientRect(); return r.width > 0 && r.y > 760 && r.y < 900 && r.x > 200 && r.x < 1030 }).map(b => { const r = b.getBoundingClientRect(); return { n: (b.getAttribute('aria-label') || b.innerText).trim().slice(0, 40), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } }); const alerts = [...document.querySelectorAll('[role=alert],[role=status],[class*=toast]')].map(e => e.innerText.trim().slice(0, 100)).filter(Boolean); return { bs, alerts } }
test('1801r', async ({ page, context }) => {
  test.setTimeout(300_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await page.addInitScript(() => localStorage.setItem('taqinor-theme', 'light')); await page.emulateMedia({ colorScheme: 'light' })
  const R = {}
  await ouvrir(page, 83, '?mode=guide'); await page.waitForTimeout(3000)
  await page.getByTestId('cal-etape-toit').click(); await page.waitForTimeout(3500)
  R.toit = await page.evaluate(MES); await cap(page, 'ACAL1801-r1-toit-clair')
  await page.getByTestId('cal-etape-electrique').click(); await page.waitForTimeout(3500)
  R.elec = await page.evaluate(MES); await cap(page, 'ACAL1804-r1-electrique-clair')
  ecrire('ACAL1801-reprise', R)
})
