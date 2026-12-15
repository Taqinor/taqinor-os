import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
const T = 'ROB6RAz16pCZFa0nR8-89u4QLnMNzR34XpS0Byuy69I'
test('1240r', async ({ page }) => {
  test.setTimeout(400_000)
  const R = { err: [], req: [] }
  page.on('pageerror', e => R.err.push('pageerror: ' + e.message.slice(0, 200)))
  page.on('console', m => { if (m.type() === 'error') R.err.push('console: ' + m.text().slice(0, 200)) })
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h })
    await page.goto('http://127.0.0.1:4321/proposition/' + T, { timeout: 120000, waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(15000)
    await page.screenshot({ path: `/home/user/sortie/p1/captures/ACAL1240r_${w}.png` })
    await page.screenshot({ path: `/home/user/sortie/p1/captures/ACAL1240r_${w}_full.png`, fullPage: true })
    const txt = await page.locator('body').innerText()
    R[w] = { len: txt.length, txt: txt.slice(0, 6000), mentions: (txt.match(/[^\n]*\b(16|10|6|20)\s*(modules?|panneaux?)[^\n]*/gi) || []), h: await page.evaluate(() => document.body.scrollHeight), canvases: await page.locator('canvas').count() }
  }
  writeFileSync('/home/user/sortie/p1/ACAL1240r.json', JSON.stringify(R, null, 2))
})
