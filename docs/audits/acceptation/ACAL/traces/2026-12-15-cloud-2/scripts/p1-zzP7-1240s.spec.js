import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
const T = 'ROB6RAz16pCZFa0nR8-89u4QLnMNzR34XpS0Byuy69I'
test('1240s', async ({ page }) => {
  test.setTimeout(300_000)
  const R = {}
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('http://127.0.0.1:4321/proposition/' + T, { timeout: 120000, waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(12000)
  R.btns = await page.evaluate(() => [...document.querySelectorAll('button,a')].map(e => (e.getAttribute('aria-label') || '') + '|' + e.innerText.trim().slice(0, 40) + '|' + (e.dataset.testid||'')).filter(s => /toit|3d|vue|plan|pose|module|panneau|simul/i.test(s)))
  R.dom = await page.evaluate(() => ({ canv: document.querySelectorAll('canvas').length, toit: (document.body.innerHTML.match(/toit|roof|3d/gi) || []).length, mods: [...document.querySelectorAll('[class*=roof],[id*=roof],[class*=viewer],[id*=viewer],[data-roof]')].map(e => e.tagName + '#' + e.id + '.' + String(e.className).slice(0, 40)) }))
  R.dock = await page.evaluate(() => [...document.querySelectorAll('[class*=dock] button,[class*=dock] a, [role=toolbar] button')].map(e => e.getAttribute('aria-label') + '|' + e.title))
  writeFileSync('/home/user/sortie/p1/ACAL1240s.json', JSON.stringify(R, null, 2))
})
