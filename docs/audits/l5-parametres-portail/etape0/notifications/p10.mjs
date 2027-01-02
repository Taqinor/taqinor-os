// Marquer une lue, tout marquer lu, annuler : la pastille suit-elle ? + aperçu au survol
import { session, shot, dump, get, BELL, panneau } from './lib.mjs'
const B = 'http://127.0.0.1:5261'
const out = {}
const s = await session('rev_commercial')
const { page } = s
const badge = () => page.locator(BELL).first().getAttribute('aria-label')
const uc = async () => (await get(page, '/notifications/notifications/unread-count/')).body
const ouvrirCloche = async () => { if (!(await page.getByText('Tout marquer lu').count()) && !(await page.locator('[data-probe=panel]:visible').count())) await page.locator(BELL).first().click(); await page.waitForTimeout(900) }
out.depart = { badge: await badge(), uc: await uc() }
await page.locator(BELL).first().click(); await page.waitForTimeout(1200)
out.textDepart = (await panneau(page))?.text
// une lue
const coches = page.locator('[data-probe=panel] [aria-label="Marquer comme lu"]')
out.nbCheck = await coches.count()
await coches.first().click(); await page.waitForTimeout(2000)
await shot(page, 'bur-com-p10-une-lue')
out.uneLue = { url: page.url(), badge: await badge(), uc: await uc(), text: (await panneau(page))?.text }
// tout marquer lu
await ouvrirCloche()
await page.getByText('Tout marquer lu').first().click(); await page.waitForTimeout(1500)
await shot(page, 'bur-com-p10-tout-lu')
out.toutLu = { badge: await badge(), uc: await uc(), text: (await panneau(page))?.text, toasts: await page.evaluate(() => [...document.querySelectorAll('[data-sonner-toast],[role=status],[role=alert]')].map((e) => e.innerText).filter(Boolean)) }
const undo = page.getByRole('button', { name: /Annuler/ }).first()
out.annulerPresent = await undo.count()
if (out.annulerPresent) { await undo.click(); await page.waitForTimeout(2500) }
out.apresAnnuler = { badge: await badge(), uc: await uc() }
await page.keyboard.press('Escape'); await page.waitForTimeout(400)
await page.locator(BELL).first().click(); await page.waitForTimeout(1200)
await shot(page, 'bur-com-p10-apres-annuler')
out.apresAnnuler.text = (await panneau(page))?.text
out.log = s.log; dump('p10', out)
console.log(JSON.stringify(out, null, 1).slice(0, 5000))
await s.close()
