// Re-contrôle P2/P3 plusieurs heures après, puis remise en l'état du ticket 5
import { session, shot, dump, get, liste, BELL } from './lib.mjs'
const B = 'http://127.0.0.1:5261'
const out = {}
const rec = await session('rev_technicien', true)
out.heureNavigateur = await rec.page.evaluate(() => [new Date().toISOString(), new Date().toString()])
out.tech = (await liste(rec.page)).map((x) => ({ id: x.id, type: x.event_type, title: x.title, link: x.link, at: x.created_at, prog: x.programmee_pour }))
out.techBadge = await rec.page.locator(BELL).first().getAttribute('aria-label')
await rec.close()
const s = await session('rev_directeur')
const { page } = s
for (const p of ['/parametres/', '/parametres/profile/', '/parametres/company/']) {
  const r = await get(page, p)
  if (r.status === 200) {
    const flat = Array.isArray(r.body) ? r.body[0] : r.body
    out[p] = Object.fromEntries(Object.entries(flat || {}).filter(([k]) => /heure|fuseau|ramadan/.test(k)))
  } else out[p] = r.status
}
await page.goto(B + '/sav?id=5'); await page.waitForTimeout(3500)
await shot(page, 'bur-dir-p5-ticket-avant-restauration')
const trig = page.locator('button:visible', { hasText: /^\s*rev_technicien\s*$/ }).last()
try {
  await trig.scrollIntoViewIfNeeded(); await trig.click(); await page.waitForTimeout(700)
  await page.getByRole('option', { name: /Non assigné/ }).click(); await page.waitForTimeout(500)
  await page.locator('button:visible', { hasText: 'Mettre à jour' }).last().click(); await page.waitForTimeout(2500)
} catch (e) { out.err = e.message.slice(0, 400) }
const t = (await get(page, '/sav/tickets/5/')).body
out.ticket5 = [t.technicien_responsable, t.statut]
out.log = s.log
dump('p5', out)
await s.close()
console.log(JSON.stringify(out, null, 1))
