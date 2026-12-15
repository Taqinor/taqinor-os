import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
test('p7m', async ({ page, context }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  R.err = await ouvrir(page, 50, '?mode=guide'); await page.waitForTimeout(2500)
  await page.getByTestId('cal-etape-toit').click(); await page.waitForTimeout(3000)
  await page.getByRole('button', { name: '3D', exact: true }).first().click(); await page.waitForTimeout(6000)
  await page.getByTestId('cal-etape-panneaux').click(); await page.waitForTimeout(6000); await cap(page, 'ACAL1984-1-panneaux-3d')
  await page.getByTestId('cal-etape-electrique').click(); await page.waitForTimeout(7000); await cap(page, 'ACAL1984-2-electrique-3d')
  R.texteCarte = await page.evaluate(() => document.body.innerText.match(/Chaîne \d[^\n]*|Onduleur[^\n]*/g))
  R.canvas = await page.evaluate(() => [...document.querySelectorAll('canvas')].map(c => { const r = c.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] }))
  // étiquettes DOM ?
  R.etiq = await page.evaluate(() => [...document.querySelectorAll('*')].filter(e => e.children.length === 0 && /^(Chaîne \d|Onduleur)$/.test(e.textContent.trim())).map(e => { const r = e.getBoundingClientRect(); return [e.textContent.trim(), Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] }))
  ecrire('p7m', R)
})
