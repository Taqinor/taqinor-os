// Pour un rôle : menus des applications, menu du compte, puis dix adresses de l'inventaire. Aucune écriture.
import { session, fermer, ecouter, nouveauJournal, photo, mesurer, texte, ecrire, calme, aller, ECRAN } from './lib.mjs'
const [profil, code, vue = 'bur'] = process.argv.slice(2)
const J = nouveauJournal()
const s = await session(profil, vue); const { page } = s
ecouter(page, J)
await page.route('**/api/django/{users,roles}/**', (r) => r.request().method() === 'GET' ? r.continue() : r.abort())
await aller(page, '/apps')
J.mesures.arriveeUrl = page.url().replace(ECRAN, '')
J.mesures.apps = await page.$$eval('button[aria-label^="Ajouter "]', (e) => e.map((b) => b.getAttribute('aria-label').replace('Ajouter ', '').replace(' aux favoris', '')))
J.mesures.bandeau = (await texte(page, 'aside', 400)).replace(/\n+/g, ' · ')
await photo(page, `${vue}-${code}-apps-1`)
await page.locator('button[aria-label*="Menu utilisateur"]').first().click().catch((e) => J.notes.push('menu: ' + e.message.slice(0, 100)))
await page.waitForTimeout(600)
J.mesures.menuCompte = (await texte(page, '[role=menu]')).replace(/\n+/g, ' · ')
await photo(page, `${vue}-${code}-menu-compte-2`)
await page.keyboard.press('Escape')
const adresses = ['/parametres', '/parametres?onglet=securite_compte', '/admin/users', '/admin/roles', '/admin/securite-identite', '/admin/gouvernance-acces', '/admin/tenants', '/admin/impersonation', '/admin/demo/nouveau', '/mot-de-passe']
J.mesures.adresses = []
let i = 0
for (const a of adresses) {
  i++
  const avant = J.reseau.length
  const ms = await aller(page, a)
  await page.waitForTimeout(500)
  const corps = (await texte(page, (await page.locator('main').count()) ? 'main' : 'body', 500)).replace(/\n+/g, ' · ')
  const toasts = await page.$$eval('[data-sonner-toast],[role=alert],[role=status]', (e) => e.map((x) => x.innerText.trim()).filter(Boolean))
  J.mesures.adresses.push({ a, url: page.url().replace(ECRAN, ''), ms, corps: corps.slice(0, 260), toasts, boutons: await page.$$eval('main button, main a', (e) => e.filter((x) => x.getBoundingClientRect().width > 0).map((x) => x.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 8)), reseau: [...new Set(J.reseau.slice(avant))] })
  await photo(page, `${vue}-${code}-adresse-${i}`)
}
await fermer(s)
ecrire(`06-adresses-${code}-${vue}`, J)
const m = J.mesures
console.log(profil, m.arriveeUrl, '|', m.bandeau, '\nAPPS', m.apps.length, m.apps.join(', '), '\nCOMPTE', m.menuCompte)
for (const x of m.adresses) console.log(`- ${x.a} -> ${x.url} ${x.ms}ms | ${x.corps.slice(0, 170)} | toasts ${JSON.stringify(x.toasts).slice(0, 160)} | ${x.reseau.join('; ')}`)
console.log(J.notes)
