import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, OUT } from './_e1lib'
test('p3e', async ({ page, context }) => {
  test.setTimeout(200000); await carteRefusee(context)
  const f = []; page.on('requestfailed', (r) => f.push(r.url().slice(0, 100))); page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') f.push('C:' + m.text().slice(0, 140)) })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/calepinage/31/client'); await page.waitForTimeout(45000)
  await page.screenshot({ path: OUT + '/captures/ACAL1838-3-reel-presentation-apres-45s.png' })
  writeFileSync(OUT + '/zze1-p3e.json', JSON.stringify({ f: f.slice(0, 15), prep: await page.getByText(/La vue 3D se prépare/).count(), glisse: await page.getByText(/Glissez/).count(), canvas: await page.locator('canvas').count() }, null, 1))
})
