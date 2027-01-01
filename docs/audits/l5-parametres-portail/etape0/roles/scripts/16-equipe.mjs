// Onglet « Équipe & rôles » : regarder seulement, toute écriture coupée.
import { session, fermer, ecouter, nouveauJournal, photo, ecrire, aller } from './lib.mjs'
const J = nouveauJournal()
const s = await session('rev_directeur'); const { page } = s
ecouter(page, J)
await page.route('**/api/**', (r) => { const m = r.request().method(); return ['GET', 'HEAD', 'OPTIONS'].includes(m) || /refresh/.test(r.request().url()) ? r.continue() : r.abort() })
await aller(page, '/parametres')
await page.locator('main').getByText('Équipe & rôles', { exact: true }).first().click(); await page.waitForTimeout(3000)
await page.evaluate(() => { document.querySelector('main').scrollTop = 0 })
const txt = (await page.locator('main').first().innerText())
J.mesures.url = page.url().split('/').pop()
J.mesures.section = txt.split('Exports planifiés').pop().replace(/\n+/g, ' · ').slice(0, 2200)
J.mesures.hauteur = await page.evaluate(() => document.querySelector('main').scrollHeight)
J.mesures.listes = await page.$$eval('main select', (e) => e.filter((x) => x.getBoundingClientRect().width).length)
await photo(page, 'bur-dir-equipe-1')
await fermer(s); ecrire('16-equipe', J)
console.log(JSON.stringify(J.mesures, null, 1), J.reseau)
