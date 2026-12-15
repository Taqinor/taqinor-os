import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire } from './_e2lib'
test('1904b', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  const a = await creerCal(request, 'P4-1904b', null); R.cal = a
  const lab = () => page.evaluate(() => [...document.querySelectorAll('*')].filter((e) => e.children.length === 0 && /\d[\d\s  ]*,?\d* m$/.test((e.textContent || '').trim()) && e.getBoundingClientRect().width > 0).map((e) => e.textContent.trim()))
  const deux = async () => { await page.mouse.click(300, 260); await page.waitForTimeout(600); await page.mouse.click(560, 260); await page.waitForTimeout(900); }
  await ouvrir(page, a.id, '?mode=guide'); await page.waitForTimeout(2500)
  await deux(); R.labSans = await lab(); await cap(page, 'ACAL1904_5_deux_points_zoom0')
  await ouvrir(page, a.id, '?mode=guide'); await page.waitForTimeout(2500)
  await page.locator('.maplibregl-ctrl-zoom-in').click(); await page.waitForTimeout(1500)
  await page.locator('.maplibregl-ctrl-zoom-in').click(); await page.waitForTimeout(1500)
  await deux(); R.labAvec = await lab(); await cap(page, 'ACAL1904_6_deux_points_zoom2')
  // boussole : aucun point posé
  await ouvrir(page, a.id, '?mode=guide'); await page.waitForTimeout(2500)
  await page.locator('#rp9-compass').click(); await page.waitForTimeout(800)
  R.etatApresBoussole = await page.locator('#rp9-status').innerText().catch(() => null)
  R.hint = await page.evaluate(() => [...document.querySelectorAll('*')].filter((e) => e.children.length === 0 && /essinez/.test(e.textContent || '')).map((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { t: e.textContent.trim().slice(0, 80), x: r.x, y: r.y, w: r.width, h: r.height, fs: cs.fontSize, vis: cs.visibility, disp: cs.display, cls: String(e.className).slice(0, 60), parent: e.parentElement && String(e.parentElement.className).slice(0, 60) } }))
  // trois points + capture, puis lire hint
  await page.mouse.click(300, 260); await page.waitForTimeout(500); await page.mouse.click(560, 260); await page.waitForTimeout(500); await page.mouse.click(560, 320); await page.waitForTimeout(1200)
  R.hint2 = await page.evaluate(() => [...document.querySelectorAll('*')].filter((e) => e.children.length === 0 && /essinez/.test(e.textContent || '')).map((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { t: e.textContent.trim().slice(0, 80), x: r.x, y: r.y, w: r.width, h: r.height, fs: cs.fontSize, vis: cs.visibility, cls: String(e.className).slice(0, 60), parent: e.parentElement && String(e.parentElement.className).slice(0, 60) } }))
  ecrire('ACAL1904b', R)
})
