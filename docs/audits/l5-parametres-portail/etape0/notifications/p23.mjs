// Le responsable accepte DEV-DEMO-0002 ; chrono sur les cloches du directeur, du commercial et du responsable
import { session, shot, dump, liste, get, BELL, panneau } from './lib.mjs'
const B = 'http://127.0.0.1:5261'
const out = { obs: {} }
const obs = {}
for (const r of ['rev_directeur', 'rev_commercial', 'rev_technicien']) {
  obs[r] = await session(r, false, 1000)
  out.obs[r] = { avant: (await liste(obs[r].page)).map((x) => x.id), pastille: await obs[r].page.locator(BELL).first().getAttribute('aria-label') }
}
const s = await session('rev_responsable', false, 1000)
const { page } = s
out.respAvant = (await liste(page)).map((x) => x.id)
await page.goto(B + '/ventes/devis?devis=2276'); await page.waitForTimeout(5000)
await page.locator('tr').filter({ hasText: 'DEV-DEMO-0002' }).first().getByRole('button', { name: 'Accepter' }).click(); await page.waitForTimeout(1200)
const d = page.locator('[role=dialog]').last()
await d.locator('input:not([type=date])').first().fill('essai-notif-accepte')
const t0 = Date.now()
await d.getByRole('button', { name: /Confirmer l.acceptation/ }).click(); await page.waitForTimeout(3000)
await shot(page, 'bur-resp-p23-apres-accepter')
out.statut = (await get(page, '/ventes/devis/2276/')).body?.statut
const vus = {}
while (Date.now() - t0 < 60000) {
  for (const [r, o] of Object.entries(obs)) { if (vus[r]) continue; const n = (await liste(o.page)).filter((x) => !out.obs[r].avant.includes(x.id)); if (n.length) vus[r] = { s: (Date.now() - t0) / 1000, l: n.map((x) => [x.event_type, x.title, x.body, x.link, x.is_action]) } }
  await page.waitForTimeout(3000)
}
out.vus = vus
out.respNouv = (await liste(page)).filter((x) => !out.respAvant.includes(x.id)).map((x) => [x.event_type, x.title, x.body, x.link])
// activité confiée au technicien (p21), revérifiée plusieurs minutes plus tard
out.techTous = (await liste(obs.rev_technicien.page)).map((x) => [x.event_type, x.title, x.body])
for (const [r, o] of Object.entries(obs)) { await o.page.goto(B + '/apps'); await o.page.waitForTimeout(3000); out.obs[r].apres = await o.page.locator(BELL).first().getAttribute('aria-label'); await o.page.locator(BELL).first().click(); await o.page.waitForTimeout(1000); out.obs[r].cloche = (await panneau(o.page))?.text; await shot(o.page, `bur-${r.slice(4, 8)}-p23-cloche`); await o.close() }
dump('p23', out); console.log(JSON.stringify(out, null, 1))
await s.close()
