// Reprise des trois lignes injectées dont le clic avait été masqué par l'aperçu au survol
import { session, shot, dump, liste, BELL, panneau } from './lib.mjs'
const B = 'http://127.0.0.1:5261'
const out = []
const s = await session('rev_directeur')
const { page } = s
const modele = (await liste(page))[0]
let n = 50
for (const [nom, type, lien] of [['chantiers-consult', 'digest', '/chantiers/consultations'], ['crm-clients', 'digest', '/crm/clients'], ['crm-client-q', 'digest', '/crm?client=1']]) {
  const faux = { ...modele, id: 990000 + (n++), event_type: type, title: 'INJECTEE ' + nom, body: 'ligne injectée', link: lien, read: false, is_action: true }
  await page.route(/notifications\/notifications\/\?unread=0/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([faux]) }))
  await page.route(/notifications\/notifications\/99\d+\//, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...faux, read: true }) }))
  await page.goto(B + '/apps'); await page.waitForTimeout(2500); await page.locator(BELL).first().click(); await page.waitForTimeout(1000); await panneau(page)
  await page.locator('[data-probe=panel] button.nb-item').filter({ hasText: 'INJECTEE ' + nom }).first().focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(5000)
  const v = await page.evaluate(() => ({ url: location.pathname + location.search, main: (document.querySelector('main') || document.body).innerText.slice(0, 250).replace(/\n+/g, ' | ') }))
  await shot(page, `bur-dir-inj-${nom}`); out.push({ nom, lien, ...v })
  await page.unrouteAll({ behavior: 'ignoreErrors' })
}
dump('p15', out); console.log(JSON.stringify(out, null, 1))
await s.close()
