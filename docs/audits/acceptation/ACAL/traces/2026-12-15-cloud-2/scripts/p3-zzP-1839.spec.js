import { test } from '@playwright/test'
import { carteRefusee, amorcer, cap, ecrire } from './_e2lib'
const ID = +process.env.CALID
for (const [nom, vp, mob] of [['tel', { width: 390, height: 844 }, true], ['bur', { width: 1440, height: 900 }, false]]) test('ACAL1839 ' + nom, async ({ page }) => {
  test.setTimeout(250_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize(vp)
  const r = { nom, id: ID, err: [] }
  page.on('console', m => { if (m.type() === 'error') r.err.push(m.text().slice(0, 160)) }); page.on('pageerror', e => r.err.push('pageerror ' + e.message.slice(0, 160)))
  await page.goto(`/calepinage/${ID}/client`); 
  await page.waitForTimeout(15000); await cap(page, `ACAL1839_${nom}_${ID}_1_prete`)
  r.boutons = await page.evaluate(() => [...document.querySelectorAll('button')].map(b => (b.innerText || b.getAttribute('aria-label') || '').trim().slice(0, 50)).filter(Boolean))
  r.textes = (await page.evaluate(() => document.body.innerText)).slice(0, 600)
  const leg = page.getByRole('button', { name: /soleil|ensoleillement|accès/i }).first()
  r.leg = await leg.count()
  if (r.leg) { await leg.click().catch(() => {}); await page.waitForTimeout(4000); await cap(page, `ACAL1839_${nom}_${ID}_2_legende`) }
  ecrire(`ACAL1839_${nom}_${ID}`, r)
})
