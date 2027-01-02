import { session, shot, dump, get, champs, liste, guetter, preparer, BELL, panneau } from './lib.mjs'
const B = 'http://127.0.0.1:5261'
const out = {}
const rec = await preparer('rev_commercial', false)
const s = await session('rev_directeur', false, 500)
const { page } = s
try {
  await page.goto(B + '/crm/leads'); await page.waitForTimeout(2500)
  await page.getByRole('button', { name: '+ Nouveau lead' }).click(); await page.waitForTimeout(1200)
  await page.locator('#lf-nom').fill('essai-notif-lead')
  await page.locator('#lf-telephone').fill('0600112233')
  await page.getByRole('button', { name: /rev_directeur$/ }).last().click(); await page.waitForTimeout(800)
  await shot(page, 'bur-dir-p1-responsable')
  await page.getByText('rev_commercial', { exact: true }).last().click(); await page.waitForTimeout(600)
  await shot(page, 'bur-dir-p1-avant-creer')
  const t0 = Date.now()
  await page.getByRole('button', { name: 'Créer le lead' }).click()
  out.lead = await guetter(rec, rec.avant, t0)
  await shot(page, 'bur-dir-p1-apres-creer')
  await rec.page.waitForTimeout(500)
  await shot(rec.page, 'bur-com-p1-recu-pastille')
  await rec.page.locator(BELL).first().click(); await rec.page.waitForTimeout(1200)
  await shot(rec.page, 'bur-com-p1-recu-cloche')
  out.panel = (await panneau(rec.page))?.text
} catch (e) { out.err = e.message.slice(0, 600); await shot(page, 'bur-dir-p1-erreur') }
out.log = s.log; dump('p1', out)
await s.close(); await rec.close()
