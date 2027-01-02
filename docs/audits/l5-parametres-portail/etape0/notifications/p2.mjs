import { session, shot, dump, get, champs, liste, guetter, preparer, BELL, panneau } from './lib.mjs'
const B = 'http://127.0.0.1:5261'
const out = { steps: [] }
const rec = await preparer('rev_technicien', true)
const s = await session('rev_directeur', false, 500)
const { page } = s
try {
  await page.goto(B + '/sav'); await page.waitForTimeout(2000)
  const tk = (await get(page, '/sav/tickets/5/')).body; out.ticket = [tk.id, tk.reference, tk.technicien_responsable]
  await page.goto(B + '/sav?id=' + tk.id); await page.waitForTimeout(3000)
  const trig = page.locator('button:visible', { hasText: '— Non assigné —' }).last()
  await trig.scrollIntoViewIfNeeded(); await trig.click(); await page.waitForTimeout(800)
  await page.getByRole('option', { name: 'rev_technicien', exact: true }).click(); await page.waitForTimeout(600)
  await shot(page, 'bur-dir-p2-technicien-choisi')
  out.btns = (await champs(page)).slice(-30)
  const save = page.locator('button:visible', { hasText: /^\s*(Enregistrer|Sauvegarder|Mettre à jour)( les modifications)?\s*$/ })
  out.saveCount = await save.count()
  const t0 = Date.now()
  if (await save.count()) await save.last().click()
  await page.waitForTimeout(800); await shot(page, 'bur-dir-p2-technicien')
  out.assign = await guetter(rec, rec.avant, t0, 50000)
  const t2 = await get(page, `/sav/tickets/${tk.id}/`); out.apres = [t2.body.technicien_responsable, t2.body.statut]
  await shot(rec.page, 'tel-tech-p2-recu-pastille')
  await rec.page.locator(BELL).first().tap(); await rec.page.waitForTimeout(1200)
  await shot(rec.page, 'tel-tech-p2-recu-cloche')
  out.panel = (await panneau(rec.page))?.text
} catch (e) { out.err = e.message.slice(0, 600); await shot(page, 'bur-dir-p2-erreur') }
out.log = s.log; dump('p2', out)
await s.close(); await rec.close()
