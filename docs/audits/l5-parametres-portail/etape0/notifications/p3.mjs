import { session, shot, dump, get, champs, liste, guetter, preparer, BELL, panneau } from './lib.mjs'
const B = 'http://127.0.0.1:5261'
const out = {}
const rec = await preparer('rev_technicien', true)
const s = await session('rev_directeur', false, 500)
const { page } = s
try {
  await page.goto(B + '/crm/leads?lead=2403'); await page.waitForTimeout(3000)
  const note = page.locator('input[placeholder*="note" i]:visible, textarea[placeholder*="note" i]:visible, textarea[placeholder*="@" i]:visible, input[placeholder*="@" i]:visible').last()
  out.noteCount = await note.count()
  await note.scrollIntoViewIfNeeded(); await note.click()
  await note.pressSequentially('essai-notif @rev_tech', { delay: 60 }); await page.waitForTimeout(1200)
  await shot(page, 'bur-dir-p3-mention-saisie')
  const sugg = page.getByRole('option', { name: /rev_technicien/ })
  out.sugg = await sugg.count()
  if (out.sugg) await sugg.first().click(); else await note.pressSequentially('nicien', { delay: 40 })
  await page.waitForTimeout(500)
  const t0 = Date.now()
  await page.locator('button:visible', { hasText: /^(Noter|Envoyer|Ajouter|Publier)$/ }).last().click()
  out.mention = await guetter(rec, rec.avant, t0, 40000)
  await shot(page, 'bur-dir-p3-mention-apres')
  await rec.page.locator(BELL).first().tap(); await rec.page.waitForTimeout(1200)
  await shot(rec.page, 'tel-tech-p3-cloche')
  out.panel = (await panneau(rec.page))?.text
  // création d'un ticket : le sélecteur de client cherche-t-il ?
  await page.goto(B + '/sav'); await page.waitForTimeout(2500)
  await page.getByRole('button', { name: 'Nouveau ticket' }).click(); await page.waitForTimeout(1500)
  await page.locator('#tqc-client').click(); await page.waitForTimeout(2500)
  await page.getByPlaceholder('Nom ou ICE…').fill('Alaoui').catch(() => {}); await page.waitForTimeout(2500)
  await shot(page, 'bur-dir-p3-client-picker')
  out.options = await page.getByRole('option').allInnerTexts()
} catch (e) { out.err = e.message.slice(0, 600); await shot(page, 'bur-dir-p3-erreur') }
out.log = s.log; dump('p3', out)
await s.close(); await rec.close()
