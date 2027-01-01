// Rejeu : remettre une action non lue, la marquer lue, suivre la pastille pendant 75 s
import { session, shot, dump, get, BELL, panneau } from './lib.mjs'
const out = { suivi: [] }
const s = await session('rev_commercial', false, 5000)
const { page } = s
const badge = async () => (await page.locator(BELL).first().getAttribute('aria-label')).replace('Notifications : ', '')
const uc = async () => (await get(page, '/notifications/notifications/unread-count/')).body.actions
const mesurer = async (etape, duree) => { const t0 = Date.now(); let prev = ''; while (Date.now() - t0 < duree) { const v = `${await badge()}/${await uc()}`; if (v !== prev) { out.suivi.push({ etape, s: (Date.now() - t0) / 1000, pastille_sur_serveur_actions: v }); prev = v } await page.waitForTimeout(1000) } out.suivi.push({ etape, fin_s: duree / 1000, pastille_sur_serveur_actions: prev }) }
await page.locator(BELL).first().click(); await page.waitForTimeout(1500)
await panneau(page)
await page.locator('[data-probe=panel] [aria-label="Marquer non-lu"]').first().click()
await mesurer('non-lu', 40000)
await panneau(page)
if (!(await page.locator('[data-probe=panel] [aria-label="Marquer comme lu"]').count())) { await page.locator(BELL).first().click(); await page.waitForTimeout(1200); await panneau(page) }
await page.locator('[data-probe=panel] [aria-label="Marquer comme lu"]').first().click()
await mesurer('lu', 75000)
await panneau(page)
await shot(page, 'bur-com-p13-pastille-apres-75s')
out.texte = (await panneau(page))?.text
await page.reload(); await page.waitForTimeout(5000)
out.apresRechargement = `${await badge()}/${await uc()}`
out.log = s.log.net; dump('p13', out); console.log(JSON.stringify(out, null, 1))
await s.close()
