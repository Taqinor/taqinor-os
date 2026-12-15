import { test } from '@playwright/test'
import { sondeCarte } from './helpers'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
const ORIGINE = [-7.6, 33.5]; const D = (Math.PI / 180) * 6378137
const ll = (cx, cy) => [ORIGINE[0] + cx / (D * Math.cos(ORIGINE[1] * Math.PI / 180)), ORIGINE[1] + cy / D]
test('729', async ({ page, context }) => {
  test.setTimeout(300_000)
  await context.addInitScript(sondeCarte); await carteRefusee(context); await amorcer(page)
  await page.setViewportSize({ width: 1600, height: 1000 })
  const id = process.env.CALID || '42'
  const out = { id, survols: [] }
  out.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(1200)
  await page.locator('#rp9-layout-toggle').click(); await page.waitForTimeout(800)
  await page.evaluate(() => document.getElementById('rp9-map').scrollIntoView({ block: 'center' }))
  await page.evaluate(() => { const m = window.__carte440(); m.fitBounds([[-7.6 - 0.0006, 33.5 - 0.0004], [-7.6 + 0.0006, 33.5 + 0.0004]], { padding: 40, duration: 0 }) })
  await page.waitForTimeout(2500)
  const px = (cx, cy) => page.evaluate(([c]) => { const m = window.__carte440(); const p = m.project(c); const r = m.getContainer().getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y } }, [ll(cx, cy)])
  for (const i of [0, 3]) {
    const p = await px(-6 + i * 2.5, -4)
    await page.mouse.move(p.x - 30, p.y + 40); await page.waitForTimeout(300)
    await page.mouse.move(p.x, p.y, { steps: 6 }); await page.waitForTimeout(1500)
    const txt = await page.evaluate(() => { const hits = [...document.querySelectorAll('body *')].filter(e => e.children.length === 0 && /Accès solaire|chaîne|Ombrage|obstruction/i.test(e.textContent || '') && e.getBoundingClientRect().width > 0); return hits.map(e => e.textContent.trim().slice(0, 200)) })
    out.survols.push({ i, p, txt })
    await cap(page, 'ACAL729-survol-' + i)
  }
  ecrire('ACAL729-mesures', out)
})
