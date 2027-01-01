// Chronos des gestes courants : ouvrir la cloche, ouvrir les préférences, ouvrir le lead depuis la notification
import { session, dump, BELL } from './lib.mjs'
const out = []
for (const [role, tel] of [['rev_directeur', false], ['rev_responsable', false], ['rev_commercial', false], ['rev_technicien', false], ['rev_commercial', true], ['rev_technicien', true]]) {
  const s = await session(role, tel, 3000)
  const { page } = s
  const m = { role, tel }
  const go = async (l) => tel ? l.tap() : l.click()
  let t = Date.now(); await go(page.locator(BELL).first())
  await page.locator('button.nb-item').first().waitFor({ timeout: 15000 }).then(() => { m.cloche_s = (Date.now() - t) / 1000 }).catch(() => { m.cloche_s = null })
  await page.waitForTimeout(500)
  const lead = page.locator('button.nb-item').filter({ hasText: 'Nouveau lead assigné' }).first()
  if (role === 'rev_commercial' && await lead.count()) {
    const b = await lead.boundingBox()
    t = Date.now()
    if (tel) await page.touchscreen.tap(b.x + 150, b.y + 14); else await lead.click({ position: { x: 150, y: 14 } })
    await page.getByText(/Lead — essai-notif/).first().waitFor({ timeout: 20000 }).then(() => { m.lead_s = (Date.now() - t) / 1000 }).catch(() => { m.lead_s = null })
    await page.goto('http://127.0.0.1:5261/apps'); await page.waitForTimeout(2500)
    await go(page.locator(BELL).first()); await page.waitForTimeout(1200)
  }
  t = Date.now(); await go(page.locator('button[aria-label*="références"], a[aria-label*="références"]').first()).catch((e) => { m.errGear = e.message.slice(0, 120) })
  await page.getByText('Tâches : rappel').first().waitFor({ timeout: 20000 }).then(() => { m.prefs_s = (Date.now() - t) / 1000 }).catch(() => { m.prefs_s = null })
  out.push(m)
  await s.close()
}
dump('p26', out); console.log(JSON.stringify(out))
